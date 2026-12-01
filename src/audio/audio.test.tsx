import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SceneContext, type SceneCue } from '../scene/SceneContext';
import palette from '../../content/sound.json';
import { ASSETS } from './assets';
import { TURN_SOUND, transitionFor } from './cues';
import { captureSoundFlag, soundEnabled } from './flag';
import { createEngine, ENTER_DELAY_MS, MASTER_CAP, MUSIC_MAX_S, TURN_DELAY_MS } from './engine';
import { loadPrefs, savePrefs } from './prefs';
import { SoundControl, VOLUME_SHOWN_MS } from './SoundControl';

// ---- a minimal Web Audio double -------------------------------------------------------------------------------
class FakeParam {
  value = 0;
  cancelScheduledValues = vi.fn();
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
}
class FakeNode {
  gain = new FakeParam();
  frequency = new FakeParam();
  detune = new FakeParam();
  Q = new FakeParam();
  threshold = new FakeParam();
  knee = new FakeParam();
  ratio = new FakeParam();
  attack = new FakeParam();
  release = new FakeParam();
  type = '';
  buffer: unknown = null;
  loop = false;
  stopped = 0;
  started = 0;
  disconnected = 0;
  connect(n: unknown) {
    return n;
  }
  disconnect() {
    this.disconnected++;
  }
  start() {
    this.started++;
  }
  stop() {
    this.stopped++;
  }
}
const contexts: FakeContext[] = [];
class FakeContext {
  state = 'suspended';
  currentTime = 0;
  sampleRate = 8000;
  destination = new FakeNode();
  nodes: FakeNode[] = [];
  closed = false;
  constructor() {
    contexts.push(this);
  }
  private node() {
    const n = new FakeNode();
    this.nodes.push(n);
    return n;
  }
  createGain = () => this.node();
  createOscillator = () => this.node();
  createBiquadFilter = () => this.node();
  createBufferSource = () => this.node();
  createDynamicsCompressor = () => this.node();
  decodeAudioData = vi.fn(async () => ({ duration: 90 }));
  createBuffer(_c: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  suspend = vi.fn(async () => {
    this.state = 'suspended';
  });
  close = vi.fn(async () => {
    this.closed = true;
  });
}
const asAudio = () => new FakeContext() as unknown as AudioContext;

beforeEach(() => {
  contexts.length = 0;
  window.localStorage.clear();
  captureSoundFlag('?sound=1'); // the control tests below need the flag; its own tests clear it
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});


// ---- which sound -----------------------------------------------------------------------------------------------
const cue = (over: Partial<SceneCue> = {}): SceneCue => ({
  key: 'tale/a@0', ambience: 'court', music: 'none', accent: 'none', transition: 'auto', ...over,
});

describe('transitionFor', () => {
  it('is quiet at the start and at the riddle', () => {
    expect(transitionFor(undefined, cue())).toBe('none');
    expect(transitionFor(cue(), cue({ key: 'shared/riddle@9', ambience: 'silence' }))).toBe('none');
  });
  it('follows the scene feeling, then the place, then turns a page', () => {
    const prev = cue();
    expect(transitionFor(prev, cue({ key: 'shared/flight@3', music: 'damru' }))).toBe('whoosh-low');
    expect(transitionFor(prev, cue({ ambience: 'temple' }))).toBe('bell');
    expect(transitionFor(prev, cue({ music: 'damru' }))).toBe('swell');
    expect(transitionFor(prev, cue({ music: 'playful' }))).toBe('tabla');
    expect(transitionFor(prev, cue({ music: 'grief-string' }))).toBe('bell-2');
    expect(transitionFor(prev, cue({ music: 'bansuri' }))).toBe('reveal');
    expect(transitionFor(prev, cue({ ambience: 'river' }))).toBe('whoosh-slow');
    expect(transitionFor(prev, cue())).toBe('page');
  });
  it("obeys the scene's own choice", () => {
    expect(transitionFor(undefined, cue({ transition: 'riser' }))).toBe('riser');
  });
  it('names only sounds that exist and have a recording', () => {
    const chosen = ['whoosh-low', 'bell', 'swell', 'tabla', 'bell-2', 'reveal', 'whoosh-slow', 'page', TURN_SOUND];
    const recorded = ASSETS.filter((a) => a.layer === 'transition').map((a) => a.id);
    for (const id of chosen) {
      expect(Object.keys(palette.transition)).toContain(id);
      expect(recorded).toContain(id);
    }
  });
  it('has a recording for every ambience but silence, indoors and workshop', () => {
    const recorded = ASSETS.filter((a) => a.layer === 'ambience').map((a) => a.id);
    expect(Object.keys(palette.ambience).filter((id) => !recorded.includes(id)).sort()).toEqual(['indoors', 'silence', 'workshop']);
  });
});

describe('prefs', () => {
  it('defaults to off, volume 3', () => {
    expect(loadPrefs()).toEqual({ on: false, volume: 3 });
  });
  it('round-trips and clamps', () => {
    savePrefs({ on: true, volume: 5 });
    expect(loadPrefs()).toEqual({ on: true, volume: 5 });
    window.localStorage.setItem('betal-pachisi:sound', JSON.stringify({ on: 'yes', volume: 99 }));
    expect(loadPrefs()).toEqual({ on: false, volume: 5 });
  });
});

// ---- engine -----------------------------------------------------------------------------------------------------
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const sources = (ctx: FakeContext) => ctx.nodes.filter((n) => n.started > 0);

describe('engine', () => {
  const started = async (load = vi.fn(async (_url: string) => new ArrayBuffer(8))) => {
    const engine = createEngine({ createContext: asAudio, load });
    await engine.start();
    return { engine, load, ctx: contexts[0] };
  };

  it('creates no AudioContext and fetches nothing until start()', () => {
    const create = vi.fn(asAudio);
    const load = vi.fn();
    const engine = createEngine({ createContext: create, load });
    engine.setAmbience('/a.m4a');
    engine.setVolume(1);
    expect(create).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
  });

  it('loops the ambience, caps the master, fetches a file once and fades to silence', async () => {
    const { engine, load, ctx } = await started();
    expect(ctx.nodes[1].ratio.value).toBeGreaterThan(4); // limiter
    engine.setVolume(5);
    expect(ctx.nodes[0].gain.linearRampToValueAtTime.mock.calls.at(-1)![0]).toBeLessThanOrEqual(MASTER_CAP);
    engine.setAmbience('/night.m4a');
    await tick();
    const loop = sources(ctx).at(-1)!;
    expect(loop.loop).toBe(true);
    engine.setAmbience('/night.m4a');
    engine.setAmbience(undefined);
    engine.setAmbience('/night.m4a');
    await tick();
    expect(load).toHaveBeenCalledTimes(1);
    engine.dispose();
  });

  it('plays the change sound after a pause, and nothing for a scene turned past', async () => {
    vi.useFakeTimers();
    const { engine, load } = await started();
    engine.enter({ music: 'none', transitionUrl: '/skip.m4a' });
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS / 2);
    engine.enter({ music: 'none', transitionUrl: '/page.m4a' });
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS + 50);
    expect(load.mock.calls.map((c) => c[0])).toEqual(['/page.m4a']);
    engine.dispose();
  });

  it('lets a scene change take the place of a leaf turn', async () => {
    vi.useFakeTimers();
    const { engine, load } = await started();
    engine.turn('/flip.m4a');
    engine.enter({ music: 'none', transitionUrl: '/page.m4a' });
    engine.turn('/flip.m4a');
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS + 50);
    expect(load.mock.calls.map((c) => c[0])).toEqual(['/page.m4a']);
    await vi.advanceTimersByTimeAsync(2000);
    engine.turn('/flip.m4a');
    await vi.advanceTimersByTimeAsync(TURN_DELAY_MS + 50);
    expect(load.mock.calls.map((c) => c[0])).toEqual(['/page.m4a', '/flip.m4a']);
    engine.dispose();
  });

  it('plays music once per cue, cut at the doorway length, even if its first scene was turned past', async () => {
    vi.useFakeTimers();
    const { engine, load, ctx } = await started();
    engine.enter({ music: 'bansuri', musicUrl: '/b.m4a' });
    engine.enter({ music: 'bansuri', musicUrl: '/b.m4a' });
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS + 50);
    expect(load).toHaveBeenCalledTimes(1);
    expect(ctx.nodes.at(-1)!.gain.linearRampToValueAtTime.mock.calls.at(-1)).toEqual([0, MUSIC_MAX_S]);
    const nodes = ctx.nodes.length;
    engine.enter({ music: 'bansuri', musicUrl: '/b.m4a' });
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS + 50);
    expect(ctx.nodes.length).toBe(nodes);
    engine.dispose();
  });

  it('stays silent when a file cannot be loaded', async () => {
    const { engine, ctx } = await started(vi.fn(async (_url: string) => Promise.reject(new Error('offline'))));
    engine.setAmbience('/n.m4a');
    await tick();
    expect(sources(ctx)).toHaveLength(0);
    engine.dispose();
  });

  it('suspends when the tab is hidden and resumes when visible', async () => {
    const { engine, ctx } = await started();
    let hidden = true;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(ctx.suspend).toHaveBeenCalledTimes(1);
    hidden = false;
    ctx.resume.mockClear();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    engine.dispose();
    vi.restoreAllMocks();
  });

  it('dispose closes the context and ignores later calls', async () => {
    const { engine, ctx } = await started();
    engine.dispose();
    expect(ctx.close).toHaveBeenCalled();
    await engine.start();
    expect(contexts.length).toBe(1);
  });
});

// ---- the control ------------------------------------------------------------------------------------------------
function withScene(ambience?: string) {
  return (
    <SceneContext.Provider value={{ mood: 'day', cue: ambience ? cue({ ambience, key: ambience }) : undefined }}>
      <SoundControl />
    </SceneContext.Provider>
  );
}

describe('SoundControl', () => {
  it('is off by default and makes no AudioContext', () => {
    const ctor = vi.fn(function () {
      return new FakeContext();
    });
    vi.stubGlobal('AudioContext', ctor);
    render(withScene('court'));
    const button = screen.getByRole('button', { name: 'ध्वनि: बंद' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveAttribute('data-sound-ambience', 'off');
    expect(screen.queryByRole('slider')).toBeNull();
    expect(ctor).not.toHaveBeenCalled();
  });

  it('starts only on a tap, follows the scene, remembers choices, and tears down on unmount', async () => {
    vi.stubGlobal('AudioContext', function () {
      return new FakeContext();
    });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
    const { rerender, unmount } = render(withScene('court'));
    const button = screen.getByRole('button', { name: 'ध्वनि: बंद' });
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
    expect(contexts[0].state).toBe('running');
    expect(button).toHaveAttribute('data-sound-ambience', 'court');
    expect(loadPrefs().on).toBe(true);
    rerender(withScene('silence'));
    expect(button).toHaveAttribute('data-sound-ambience', 'silence');
    rerender(withScene());
    expect(button).toHaveAttribute('data-sound-ambience', 'silence');
    expect(screen.getByRole('slider')).toHaveAttribute('max', '5');
    fireEvent.change(screen.getByRole('slider'), { target: { value: '5' } });
    expect(loadPrefs().volume).toBe(5);
    unmount();
    expect(contexts[0].close).toHaveBeenCalled();
  });

  it('does not start sound at load even if "on" was saved', () => {
    savePrefs({ on: true, volume: 5 });
    const ctor = vi.fn();
    vi.stubGlobal('AudioContext', ctor);
    render(withScene('court'));
    expect(screen.getByRole('button', { name: 'ध्वनि: बंद' })).toHaveAttribute('aria-pressed', 'false');
    expect(ctor).not.toHaveBeenCalled();
  });

  it('stays quietly off when Web Audio is unavailable', async () => {
    vi.stubGlobal('AudioContext', undefined);
    render(withScene('court'));
    const button = screen.getByRole('button', { name: 'ध्वनि: बंद' });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('sound flag', () => {
  it('is off unless asked for, is kept once asked, and can be taken away', () => {
    window.localStorage.clear();
    expect(soundEnabled('')).toBe(false);
    captureSoundFlag('?sound=1');
    expect(soundEnabled('')).toBe(true); // a later page has no query
    expect(soundEnabled('?sound=0')).toBe(false);
    captureSoundFlag('?sound=0');
    expect(soundEnabled('')).toBe(false);
    expect(soundEnabled('?sound=1')).toBe(true); // still works while it is in the address
  });
  it('draws nothing and loads nothing without the flag', () => {
    window.localStorage.clear();
    const ctor = vi.fn();
    vi.stubGlobal('AudioContext', ctor);
    const { container } = render(withScene('court'));
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('button')).toBeNull();
    expect(ctor).not.toHaveBeenCalled();
  });
  it('shows the volume slider briefly: on turning on, on a click of the volume button, after each move', async () => {
    vi.stubGlobal('AudioContext', function () {
      return new FakeContext();
    });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
    render(withScene('court'));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'ध्वनि: बंद' }));
    });
    expect(screen.getByRole('slider')).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(VOLUME_SHOWN_MS - 100));
    fireEvent.change(screen.getByRole('slider'), { target: { value: '4' } });
    act(() => void vi.advanceTimersByTime(VOLUME_SHOWN_MS - 100));
    expect(screen.getByRole('slider')).toBeInTheDocument(); // the move gave it a fresh timer
    act(() => void vi.advanceTimersByTime(200));
    expect(screen.queryByRole('slider')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'आवाज़' }));
    expect(screen.getByRole('slider')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'आवाज़' }));
    expect(screen.queryByRole('slider')).toBeNull();
  });
});
