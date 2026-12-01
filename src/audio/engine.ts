// The sound engine: Web Audio only, no React. Loaded lazily the first time a reader turns sound on (D-028).
// Two layers of recordings (D-029, D-072): a looping ambience, and one-shots (a scene change, a turned leaf, music
// at a doorway). Files are fetched only when first asked for. Master level is capped and runs through a limiter.

export interface SoundEngine {
  /** True between start() and stop(). */
  readonly running: boolean;
  /** Must be called from a user gesture. Creates the AudioContext and begins the current ambience. */
  start(): Promise<void>;
  /** The looping ambience; undefined is silence. */
  setAmbience(url: string | undefined): void;
  /** A new scene: its change sound, and its music unless that music already had its entry. */
  enter(shot: Shot): void;
  /** A turned leaf; skipped when a scene change sounds at the same moment. */
  turn(url: string | undefined): void;
  /** 0 to 1 of the capped master level. */
  setVolume(volume: number): void;
  /** Fade out and suspend; start() resumes. */
  stop(): Promise<void>;
  /** Release everything. The engine cannot be used afterwards. */
  dispose(): void;
}

export interface Shot {
  transitionUrl?: string;
  music: string;
  musicUrl?: string;
}

export interface EngineOptions {
  createContext?: () => AudioContext;
  /** For tests: how a sound file's bytes are read. */
  load?: (url: string) => Promise<ArrayBuffer>;
  /** For tests: where visibility is read from. */
  doc?: Document;
}

/** Hard ceiling on the master gain (D-027: sound is felt, not heard first). */
export const MASTER_CAP = 0.7;
export const CROSSFADE_S = 3;
export const SILENCE_FADE_S = 2;
/** A scene must hold this long before its sounds play, so turning quickly past it stays quiet. */
export const ENTER_DELAY_MS = 500;
/** A leaf turn waits this long, so that a scene change at the same moment can take its place. */
export const TURN_DELAY_MS = 250;
export const TURN_LEVEL = 0.35;
export const SHOT_LEVEL = 0.8;
/** Music is a doorway, not a score under the text (D-104): it leaves after this long. */
export const MUSIC_MAX_S = 45;
export const MUSIC_IN_S = 2;
export const MUSIC_OUT_S = 4;
export const MUSIC_LEVEL = 0.8;

function ramp(param: AudioParam, from: number, to: number, now: number, seconds: number): void {
  param.cancelScheduledValues(now);
  param.setValueAtTime(from, now);
  param.linearRampToValueAtTime(to, now + seconds);
}

interface Loop {
  url: string;
  gain: GainNode;
  source: AudioBufferSourceNode | null;
  stopped: boolean;
}

export function createEngine(options: EngineOptions = {}): SoundEngine {
  const doc = options.doc ?? document;
  const make =
    options.createContext ??
    (() => {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) throw new Error('Web Audio is not available');
      return new Ctor();
    });
  const load =
    options.load ??
    (async (url: string) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Sound ${url}: ${response.status}`);
      return response.arrayBuffer();
    });

  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let wanted: string | undefined;
  let volume = 0.67;
  let running = false;
  let disposed = false;
  let current: Loop | null = null;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const buffers = new Map<string, Promise<AudioBuffer>>();
  let musicCue = 'none';
  /** The music cue that has had its entry; one turned past too quickly still gets it later. */
  let heard = 'none';
  let playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  let entering: ReturnType<typeof setTimeout> | null = null;
  let turning: ReturnType<typeof setTimeout> | null = null;
  let lastEntry = -Infinity;
  let entry = 0;

  const level = () => MASTER_CAP * volume;
  const later = (fn: () => void, ms: number) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
    return timer;
  };
  const cancel = (timer: ReturnType<typeof setTimeout> | null) => {
    if (!timer) return;
    clearTimeout(timer);
    timers.delete(timer);
  };

  function bufferFor(c: AudioContext, url: string): Promise<AudioBuffer> {
    let found = buffers.get(url);
    if (!found) {
      found = load(url).then((bytes) => c.decodeAudioData(bytes));
      buffers.set(url, found);
      found.catch(() => buffers.delete(url)); // a failed download may be tried again
    }
    return found;
  }

  function retire(loop: Loop, seconds: number) {
    if (!ctx) return;
    loop.stopped = true;
    ramp(loop.gain.gain, loop.gain.gain.value, 0, ctx.currentTime, seconds);
    later(() => {
      loop.source?.stop();
      loop.gain.disconnect();
    }, (seconds + 0.3) * 1000);
  }

  function applyAmbience() {
    if (!ctx || !master || !running) return;
    if ((current?.url ?? undefined) === wanted) return;
    if (current) retire(current, wanted ? CROSSFADE_S : SILENCE_FADE_S);
    current = null;
    if (!wanted) return;
    const c = ctx;
    const gain = c.createGain();
    gain.gain.value = 0;
    gain.connect(master);
    const loop: Loop = { url: wanted, gain, source: null, stopped: false };
    current = loop;
    bufferFor(c, wanted).then(
      (buffer) => {
        if (loop.stopped) return;
        const source = c.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(gain);
        source.start();
        loop.source = source;
        ramp(gain.gain, 0, 1, c.currentTime, CROSSFADE_S);
      },
      () => {}, // no file, no ambience: the page stays readable
    );
  }

  function once(c: AudioContext, url: string, gainValue: number, id: number) {
    void bufferFor(c, url).then(
      (buffer) => {
        if (id !== entry || !running || !master || doc.hidden) return;
        const source = c.createBufferSource();
        source.buffer = buffer;
        const gain = c.createGain();
        gain.gain.value = gainValue;
        source.connect(gain).connect(master);
        source.start();
      },
      () => {},
    );
  }

  function endMusic(seconds: number) {
    if (!ctx || !playing) return;
    const { source, gain } = playing;
    playing = null;
    const now = ctx.currentTime;
    ramp(gain.gain, gain.gain.value, 0, now, seconds);
    source.stop(now + seconds);
  }

  function playMusic(c: AudioContext, buffer: AudioBuffer) {
    if (!master) return;
    const now = c.currentTime;
    const length = Math.min(buffer.duration, MUSIC_MAX_S);
    const source = c.createBufferSource();
    source.buffer = buffer;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(MUSIC_LEVEL, now + Math.min(MUSIC_IN_S, length / 2));
    gain.gain.setValueAtTime(MUSIC_LEVEL, now + Math.max(length / 2, length - MUSIC_OUT_S));
    gain.gain.linearRampToValueAtTime(0, now + length);
    source.connect(gain).connect(master);
    source.start(now);
    source.stop(now + length);
    playing = { source, gain };
  }

  function cancelEntry() {
    entry++;
    cancel(entering);
    entering = null;
  }

  function onVisibility() {
    if (!ctx || disposed) return;
    if (doc.hidden) void ctx.suspend();
    else if (running) void ctx.resume();
  }

  return {
    get running() {
      return running;
    },
    async start() {
      if (disposed) return;
      if (!ctx) {
        ctx = make();
        master = ctx.createGain();
        master.gain.value = 0;
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -14;
        limiter.knee.value = 12;
        limiter.ratio.value = 12;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.25;
        master.connect(limiter).connect(ctx.destination);
      }
      running = true;
      await ctx.resume();
      if (disposed || !running || !master) return;
      ramp(master.gain, master.gain.value, level(), ctx.currentTime, 0.4);
      applyAmbience();
      doc.addEventListener('visibilitychange', onVisibility);
    },
    setAmbience(url) {
      wanted = url;
      applyAmbience();
    },
    enter(shot) {
      if (disposed) return;
      cancelEntry();
      cancel(turning);
      turning = null;
      musicCue = shot.music;
      if (!ctx || !running) return;
      lastEntry = performance.now();
      if (shot.music !== heard) {
        endMusic(SILENCE_FADE_S);
        heard = 'none';
      }
      const id = entry;
      entering = later(() => {
        entering = null;
        const c = ctx;
        if (!c || !running || doc.hidden || id !== entry) return;
        if (shot.transitionUrl) once(c, shot.transitionUrl, SHOT_LEVEL, id);
        const fresh = shot.music !== heard;
        heard = shot.music;
        if (fresh && shot.musicUrl) {
          void bufferFor(c, shot.musicUrl).then(
            (buffer) => {
              // still the same music cue, though the reader may have moved on a scene
              if (running && musicCue === shot.music && !playing) playMusic(c, buffer);
            },
            () => {},
          );
        }
      }, ENTER_DELAY_MS);
    },
    turn(url) {
      if (!ctx || !running || !url || doc.hidden) return;
      if (performance.now() - lastEntry < TURN_DELAY_MS * 2) return;
      cancel(turning);
      const c = ctx;
      const id = entry;
      turning = later(() => {
        turning = null;
        once(c, url, TURN_LEVEL, id);
      }, TURN_DELAY_MS);
    },
    setVolume(v) {
      volume = Math.min(1, Math.max(0, v));
      if (ctx && master && running) ramp(master.gain, master.gain.value, level(), ctx.currentTime, 0.2);
    },
    async stop() {
      if (!running || !ctx || !master) return;
      running = false;
      cancelEntry();
      endMusic(0.4);
      heard = 'none'; // turned on again, the scene's music may enter again
      const c = ctx;
      ramp(master.gain, master.gain.value, 0, c.currentTime, 0.4);
      await new Promise<void>((resolve) => later(resolve, 450));
      if (disposed || running) return;
      if (current) {
        current.stopped = true;
        current.source?.stop();
        current.gain.disconnect();
      }
      current = null; // start() fetches nothing new: the buffer is cached
      doc.removeEventListener('visibilitychange', onVisibility);
      await c.suspend();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      running = false;
      cancelEntry();
      endMusic(0);
      timers.forEach(clearTimeout);
      timers.clear();
      doc.removeEventListener('visibilitychange', onVisibility);
      current?.source?.stop();
      current = null;
      buffers.clear();
      const c = ctx;
      ctx = null;
      master = null;
      void c?.close().catch(() => {});
    },
  };
}
