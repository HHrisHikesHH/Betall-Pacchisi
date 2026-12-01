import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MOODS } from '../scene/moods';
import { SceneContext } from '../scene/SceneContext';
import palette from '../../content/sound.json';
import { ACCENTS } from './accents';
import { AMBIENCE_BED, BED_NAMES, bedFor } from './beds';
import { BREATH, createEngine, ENTER_DELAY_MS, MASTER_CAP, MUSIC_MAX_S } from './engine';
import { loadPrefs, savePrefs } from './prefs';
import { SoundControl } from './SoundControl';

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
  disconnected = 0;
  connect(n: unknown) {
    return n;
  }
  disconnect() {
    this.disconnected++;
  }
  start() {}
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
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// ---- mood to bed ----------------------------------------------------------------------------------------------
describe('bedFor', () => {
  it('maps each mood to its own bed and neutral to silence', () => {
    expect(bedFor({ mood: 'day' })).toBe('day');
    expect(bedFor({ mood: 'dusk' })).toBe('dusk');
    expect(bedFor({ mood: 'night' })).toBe('night');
    expect(bedFor({ mood: 'fire' })).toBe('fire');
    expect(bedFor({ mood: 'forest' })).toBe('forest');
    expect(bedFor({ mood: 'neutral' })).toBeNull();
    expect(MOODS.filter((m) => bedFor({ mood: m }) === null)).toEqual(['neutral']);
    expect(new Set(BED_NAMES).size).toBe(BED_NAMES.length);
  });
  it('lets the ambience cue beat the mood, silence included', () => {
    for (const mood of MOODS) expect(bedFor({ mood, cue: { ambience: 'silence' } })).toBeNull();
    expect(bedFor({ mood: 'night', cue: { ambience: 'sea' } })).toBe('sea');
  });
  it('has a bed or a chosen silence for every ambience in the palette', () => {
    expect(Object.keys(AMBIENCE_BED).sort()).toEqual(Object.keys(palette.ambience).sort());
  });
});

describe('prefs', () => {
  it('defaults to off, volume 2', () => {
    expect(loadPrefs()).toEqual({ on: false, volume: 2 });
  });
  it('round-trips and clamps', () => {
    savePrefs({ on: true, volume: 3 });
    expect(loadPrefs()).toEqual({ on: true, volume: 3 });
    window.localStorage.setItem('betal-pachisi:sound', JSON.stringify({ on: 'yes', volume: 99 }));
    expect(loadPrefs()).toEqual({ on: false, volume: 3 });
  });
  it('survives unreadable and blocked storage', () => {
    window.localStorage.setItem('betal-pachisi:sound', '{oops');
    expect(loadPrefs()).toEqual({ on: false, volume: 2 });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => savePrefs({ on: true, volume: 1 })).not.toThrow();
    expect(loadPrefs()).toEqual({ on: false, volume: 2 });
    vi.restoreAllMocks();
  });
});

// ---- engine -----------------------------------------------------------------------------------------------------
describe('engine', () => {
  it('rustles a turned leaf only while running, through the capped master', async () => {
    const engine = createEngine({ createContext: asAudio, random: () => 0.5 });
    engine.turn(); // stopped: nothing is made
    expect(contexts).toHaveLength(0);
    await engine.start();
    const ctx = contexts[0];
    const before = ctx.nodes.length;
    engine.turn();
    expect(ctx.nodes.length).toBe(before + 3); // source, filter, gain
    engine.dispose();
  });

  it('creates no AudioContext until start() (no audio before a user gesture)', () => {
    const create = vi.fn(asAudio);
    const engine = createEngine({ createContext: create });
    engine.setBed('day');
    engine.setVolume(1);
    expect(create).not.toHaveBeenCalled();
    expect(engine.running).toBe(false);
  });

  it('starts the requested bed, caps master gain, crossfades, and fades to silence', async () => {
    vi.useFakeTimers();
    const engine = createEngine({ createContext: asAudio, random: () => 0.5 });
    engine.setBed('day');
    await engine.start();
    const ctx = contexts[0];
    expect(ctx.resume).toHaveBeenCalled();
    expect(engine.running).toBe(true);
    const master = ctx.nodes[0];
    const limiter = ctx.nodes[1];
    expect(limiter.ratio.value).toBeGreaterThan(4);
    const last = master.gain.linearRampToValueAtTime.mock.calls.at(-1)!;
    expect(last[0]).toBeLessThanOrEqual(MASTER_CAP);
    engine.setVolume(5);
    expect(master.gain.linearRampToValueAtTime.mock.calls.at(-1)![0]).toBeLessThanOrEqual(MASTER_CAP);

    const before = ctx.nodes.length;
    engine.setBed('fire');
    expect(ctx.nodes.length).toBeGreaterThan(before); // the new bed is built
    engine.setBed(null);
    expect(engine.bed).toBeNull();
    const built = ctx.nodes.length;
    engine.setBed(null);
    expect(ctx.nodes.length).toBe(built);
    await vi.advanceTimersByTimeAsync(4000);
    engine.dispose();
  });

  it('builds every bed without throwing', async () => {
    for (const name of BED_NAMES) {
      const engine = createEngine({ createContext: asAudio });
      engine.setBed(name);
      await engine.start();
      expect(engine.bed).toBe(name);
      engine.dispose();
    }
  });

  it('suspends when the tab is hidden and resumes when visible', async () => {
    const engine = createEngine({ createContext: asAudio });
    await engine.start();
    const ctx = contexts[0];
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

  it('stays suspended on becoming visible if the reader turned sound off', async () => {
    vi.useFakeTimers();
    const engine = createEngine({ createContext: asAudio });
    await engine.start();
    const ctx = contexts[0];
    const stopping = engine.stop();
    await vi.advanceTimersByTimeAsync(500);
    await stopping;
    expect(ctx.suspend).toHaveBeenCalled();
    ctx.resume.mockClear();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(ctx.resume).not.toHaveBeenCalled();
    engine.dispose();
  });

  it('dispose closes the context, stops sources and ignores later calls', async () => {
    const engine = createEngine({ createContext: asAudio });
    engine.setBed('night');
    await engine.start();
    const ctx = contexts[0];
    engine.dispose();
    expect(ctx.close).toHaveBeenCalled();
    expect(ctx.nodes.some((n) => n.stopped > 0)).toBe(true);
    await engine.start();
    expect(contexts.length).toBe(1);
  });
});

// ---- the control ------------------------------------------------------------------------------------------------
// ---- doorways ---------------------------------------------------------------------------------------------------
describe('entering a scene', () => {
  const started = async () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => new ArrayBuffer(8));
    const engine = createEngine({ createContext: asAudio, random: () => 0.5, load });
    const starting = engine.start();
    await starting;
    return { engine, load, ctx: contexts[0] };
  };
  const wait = () => vi.advanceTimersByTimeAsync(ENTER_DELAY_MS + 50);

  it('plays music once when the cue changes, and cuts it at the doorway length', async () => {
    const { engine, load, ctx } = await started();
    engine.enter({ music: 'bansuri', musicUrl: '/b.m4a', accent: 'none' });
    await wait();
    expect(load).toHaveBeenCalledTimes(1);
    const source = ctx.nodes.at(-2)!; // source, then its gain
    expect(source.loop).toBe(false);
    expect(source.gain.linearRampToValueAtTime).not.toHaveBeenCalled();
    expect(ctx.nodes.at(-1)!.gain.linearRampToValueAtTime.mock.calls.at(-1)).toEqual([0, MUSIC_MAX_S]);
    const nodes = ctx.nodes.length;
    engine.enter({ music: 'bansuri', musicUrl: '/b.m4a', accent: 'none' });
    await wait();
    expect(ctx.nodes.length).toBe(nodes); // the same cue does not start again
    engine.enter({ music: 'none', accent: 'none' });
    expect(source.stopped).toBeGreaterThan(1);
    engine.dispose();
  });

  it('stays quiet for a scene turned past', async () => {
    const { engine, load } = await started();
    engine.enter({ music: 'damru', musicUrl: '/d.m4a', accent: 'gem-fall' });
    await vi.advanceTimersByTimeAsync(ENTER_DELAY_MS / 2);
    engine.enter({ music: 'none', accent: 'none' });
    await wait();
    expect(load).not.toHaveBeenCalled();
    engine.dispose();
  });

  it('still plays music whose first scene was turned past', async () => {
    const { engine, load } = await started();
    engine.enter({ music: 'bansuri', musicUrl: '/b.m4a', accent: 'none' });
    engine.enter({ music: 'bansuri', musicUrl: '/b.m4a', accent: 'none' });
    await wait();
    expect(load).toHaveBeenCalledTimes(1);
    engine.dispose();
  });

  it('generates its accents, and a breath drops the ambience', async () => {
    const { engine, ctx } = await started();
    for (const accent of Object.keys(ACCENTS)) {
      const before = ctx.nodes.length;
      engine.enter({ music: 'none', accent });
      await wait();
      expect(ctx.nodes.length, accent).toBeGreaterThan(before);
    }
    const bus = ctx.nodes[2];
    engine.enter({ music: 'none', accent: BREATH });
    await wait();
    expect(bus.gain.linearRampToValueAtTime.mock.calls.map((c) => c[0])).toEqual([0, 1]);
    engine.dispose();
  });

  it('falls back to the generated bed when a recording cannot be loaded', async () => {
    const engine = createEngine({ createContext: asAudio, load: async () => Promise.reject(new Error('offline')) });
    engine.setBed('night', '/n.m4a');
    await engine.start();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(contexts[0].nodes.length).toBeGreaterThan(10);
    engine.dispose();
  });
});

function withScene(mood: 'day' | 'neutral' | 'fire', sound?: 'silence') {
  return (
    <SceneContext.Provider value={{ mood, cue: sound && { key: 'q', ambience: sound, music: 'none', accent: 'none' } }}>
      <SoundControl />
    </SceneContext.Provider>
  );
}

describe('SoundControl', () => {
  it('is off by default, makes no AudioContext, and has an accessible name and aria-pressed', () => {
    const ctor = vi.fn(function () {
      return new FakeContext();
    });
    vi.stubGlobal('AudioContext', ctor);
    render(withScene('day'));
    const button = screen.getByRole('button', { name: 'ध्वनि: बंद' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveAttribute('data-sound-bed', 'off');
    expect(screen.queryByRole('slider')).toBeNull();
    expect(ctor).not.toHaveBeenCalled();
  });

  it('starts only on a tap, follows the scene, remembers choices, and tears down on unmount', async () => {
    vi.stubGlobal('AudioContext', function () {
      return new FakeContext();
    });
    const { rerender, unmount } = render(withScene('day'));
    const button = screen.getByRole('button', { name: 'ध्वनि: बंद' });
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
    expect(contexts.length).toBe(1);
    expect(contexts[0].state).toBe('running');
    expect(button).toHaveAttribute('data-sound-bed', 'day');
    expect(button).toHaveTextContent('ध्वनि: चालू');
    expect(loadPrefs().on).toBe(true);

    rerender(withScene('fire'));
    expect(button).toHaveAttribute('data-sound-bed', 'fire');
    rerender(withScene('fire', 'silence'));
    expect(button).toHaveAttribute('data-sound-bed', 'silence');
    rerender(withScene('neutral'));
    expect(button).toHaveAttribute('data-sound-bed', 'silence');

    fireEvent.change(screen.getByRole('slider'), { target: { value: '3' } });
    expect(loadPrefs().volume).toBe(3);

    unmount();
    expect(contexts[0].close).toHaveBeenCalled();
  });

  it('does not start sound at load even if "on" was saved', () => {
    savePrefs({ on: true, volume: 3 });
    const ctor = vi.fn();
    vi.stubGlobal('AudioContext', ctor);
    render(withScene('day'));
    expect(screen.getByRole('button', { name: 'ध्वनि: बंद' })).toHaveAttribute('aria-pressed', 'false');
    expect(ctor).not.toHaveBeenCalled();
  });

  it('stays quietly off when Web Audio is unavailable', async () => {
    vi.stubGlobal('AudioContext', undefined);
    render(withScene('day'));
    const button = screen.getByRole('button', { name: 'ध्वनि: बंद' });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });
});
