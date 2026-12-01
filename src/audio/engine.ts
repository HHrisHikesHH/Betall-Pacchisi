// The sound engine: Web Audio only, no React. Loaded lazily the first time a reader turns sound on (D-028).
// Three layers: a looping ambience, music that enters once at a doorway, and one-shot accents. Recordings play
// where one is registered; otherwise ambience and some accents are generated from code (D-029). Master level is
// capped low and runs through a limiter.
import { ACCENTS } from './accents';
import type { BedName } from './beds';
import { buildBed, type Bed } from './synth';

export interface SoundEngine {
  /** The bed currently asked for (null: silence). */
  readonly bed: BedName | null;
  /** True between start() and stop(). */
  readonly running: boolean;
  /** Must be called from a user gesture. Creates the AudioContext and begins the current bed. */
  start(): Promise<void>;
  /** The looping ambience: a recording if `url` is given, else the generated bed; null bed and no url: silence. */
  setBed(name: BedName | null, url?: string): void;
  /** A new scene. Its music plays once unless it is already the cue; its accent sounds once. */
  enter(shot: Shot): void;
  /** 0 to 1 of the capped master level. */
  setVolume(volume: number): void;
  /** A soft rustle of a leaf being turned; nothing while stopped. */
  turn(): void;
  /** Fade out and suspend; start() resumes. */
  stop(): Promise<void>;
  /** Release everything. The engine cannot be used afterwards. */
  dispose(): void;
}

export interface Shot {
  music: string;
  musicUrl?: string;
  accent: string;
  accentUrl?: string;
}

export interface EngineOptions {
  /** For tests: how a sound file's bytes are read. */
  load?: (url: string) => Promise<ArrayBuffer>;
  createContext?: () => AudioContext;
  random?: () => number;
  /** For tests: where visibility is read from. */
  doc?: Document;
}

/** Hard ceiling on the master gain (D-027: sound is felt, not heard first). */
export const MASTER_CAP = 0.25;
export const CROSSFADE_S = 3;
export const SILENCE_FADE_S = 2;
const SCHEDULE_EVERY_MS = 400;
/** The page-turn rustle: length and level before the master gain. */
export const TURN_S = 0.28;
export const TURN_LEVEL = 0.5;
const LOOKAHEAD_S = 1.5;
/** A scene must hold this long before its music and accent sound, so turning past it stays quiet. */
export const ENTER_DELAY_MS = 700;
/** Music is a doorway, not a score under the text (D-104): it leaves after this long. */
export const MUSIC_MAX_S = 45;
export const MUSIC_IN_S = 2;
export const MUSIC_OUT_S = 4;
export const MUSIC_LEVEL = 0.8;
/** The accent that is a silence: the ambience drops away for one breath. */
export const BREATH = 'child-silence';
const BREATH_S = 2.5;

interface Live {
  key: string;
  bed: Bed;
}

function ramp(param: AudioParam, from: number, to: number, now: number, seconds: number): void {
  param.cancelScheduledValues(now);
  param.setValueAtTime(from, now);
  param.linearRampToValueAtTime(to, now + seconds);
}

export function createEngine(options: EngineOptions = {}): SoundEngine {
  const doc = options.doc ?? document;
  const random = options.random ?? Math.random;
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
  let ambience: GainNode | null = null;
  let wanted: BedName | null = null;
  let wantedUrl: string | undefined;
  let musicCue = 'none';
  /** The music cue that has had its entry; one turned past too quickly still gets it later. */
  let heard = 'none';
  let playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  let entering: ReturnType<typeof setTimeout> | null = null;
  let entry = 0;
  const buffers = new Map<string, Promise<AudioBuffer>>();
  let volume = 0.7;
  let running = false;
  let disposed = false;
  let current: Live | null = null;
  const retiring = new Set<Live>();
  const retireTimers = new Set<ReturnType<typeof setTimeout>>();
  let tick: ReturnType<typeof setInterval> | null = null;

  const level = () => MASTER_CAP * volume;

  function bufferFor(c: AudioContext, url: string): Promise<AudioBuffer> {
    let found = buffers.get(url);
    if (!found) {
      found = load(url).then((bytes) => c.decodeAudioData(bytes));
      buffers.set(url, found);
      found.catch(() => buffers.delete(url)); // a failed download may be tried again
    }
    return found;
  }

  /** A recording on a loop, shaped like a bed. If it cannot be loaded, the generated bed takes its place. */
  function recordedBed(c: AudioContext, url: string, fallback: BedName | null): Bed {
    const out = c.createGain();
    let source: AudioBufferSourceNode | null = null;
    let spare: Bed | null = null;
    let stopped = false;
    bufferFor(c, url).then(
      (buffer) => {
        if (stopped) return;
        source = c.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(out);
        source.start();
      },
      () => {
        if (stopped || !fallback) return;
        spare = buildBed(c, fallback, random);
        spare.out.connect(out);
      },
    );
    return {
      out,
      schedule: (until) => spare?.schedule(until),
      stop: () => {
        stopped = true;
        source?.stop();
        spare?.stop();
        out.disconnect();
      },
    };
  }

  function applyBed() {
    if (!ctx || !ambience || !running) return;
    const key = wantedUrl ?? wanted;
    if (current ? current.key === key : key === null) return;
    const now = ctx.currentTime;
    if (current) {
      const old = current;
      current = null;
      const secs = key === null ? SILENCE_FADE_S : CROSSFADE_S;
      ramp(old.bed.out.gain, old.bed.out.gain.value, 0, now, secs);
      retiring.add(old);
      const timer = setTimeout(
        () => {
          retireTimers.delete(timer);
          retiring.delete(old);
          old.bed.stop();
        },
        (secs + 0.3) * 1000,
      );
      retireTimers.add(timer);
    }
    if (key !== null) {
      const bed = wantedUrl ? recordedBed(ctx, wantedUrl, wanted) : buildBed(ctx, wanted as BedName, random);
      bed.out.gain.value = 0;
      bed.out.connect(ambience);
      ramp(bed.out.gain, 0, 1, now, CROSSFADE_S);
      bed.schedule(now + LOOKAHEAD_S);
      current = { key, bed };
    }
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

  function playAccent(c: AudioContext, shot: Shot) {
    if (!master || !ambience) return;
    const now = c.currentTime;
    if (shot.accentUrl) {
      const id = entry;
      void bufferFor(c, shot.accentUrl).then(
        (buffer) => {
          if (id !== entry || !running || !master) return;
          const source = c.createBufferSource();
          source.buffer = buffer;
          source.connect(master);
          source.start();
        },
        () => {},
      );
    } else if (shot.accent === BREATH) {
      ambience.gain.cancelScheduledValues(now);
      ambience.gain.setValueAtTime(ambience.gain.value, now);
      ambience.gain.linearRampToValueAtTime(0, now + 0.15);
      ambience.gain.setValueAtTime(0, now + BREATH_S);
      ambience.gain.linearRampToValueAtTime(1, now + BREATH_S + 1);
    } else {
      ACCENTS[shot.accent]?.(c, master, now, random);
    }
  }

  function cancelEntry() {
    entry++;
    if (entering) clearTimeout(entering);
    entering = null;
  }

  function onVisibility() {
    if (!ctx || disposed) return;
    if (doc.hidden) void ctx.suspend();
    else if (running) void ctx.resume();
  }

  const engine: SoundEngine = {
    get bed() {
      return wanted;
    },
    get running() {
      return running;
    },
    enter(shot) {
      if (disposed) return;
      cancelEntry();
      musicCue = shot.music;
      if (!ctx || !running) return;
      if (shot.music !== heard) {
        endMusic(SILENCE_FADE_S);
        heard = 'none';
      }
      const id = entry;
      entering = setTimeout(() => {
        entering = null;
        const c = ctx;
        if (!c || !running || doc.hidden || id !== entry) return;
        playAccent(c, shot);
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
        ambience = ctx.createGain();
        ambience.gain.value = 1;
        ambience.connect(master);
      }
      running = true;
      await ctx.resume();
      if (disposed || !running || !master) return;
      ramp(master.gain, master.gain.value, level(), ctx.currentTime, 0.4);
      applyBed();
      doc.addEventListener('visibilitychange', onVisibility);
      if (!tick) {
        tick = setInterval(() => {
          if (!ctx || doc.hidden) return;
          current?.bed.schedule(ctx.currentTime + LOOKAHEAD_S);
        }, SCHEDULE_EVERY_MS);
      }
    },
    setBed(name, url) {
      wanted = name;
      wantedUrl = url;
      applyBed();
    },
    setVolume(v) {
      volume = Math.min(1, Math.max(0, v));
      if (ctx && master && running) ramp(master.gain, master.gain.value, level(), ctx.currentTime, 0.2);
    },
    turn() {
      if (!ctx || !master || !running || doc.hidden) return;
      // a quarter second of filtered noise, swept down: paper, not a click
      const now = ctx.currentTime;
      const length = Math.floor(ctx.sampleRate * TURN_S);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.8;
      filter.frequency.setValueAtTime(2600, now);
      filter.frequency.exponentialRampToValueAtTime(900, now + TURN_S);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(TURN_LEVEL, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + TURN_S);
      source.connect(filter).connect(gain).connect(master);
      source.start(now);
      source.stop(now + TURN_S);
    },
    async stop() {
      if (!running || !ctx || !master) return;
      running = false;
      cancelEntry();
      endMusic(0.4);
      heard = 'none'; // turned on again, the scene's music may enter again
      const c = ctx;
      ramp(master.gain, master.gain.value, 0, c.currentTime, 0.4);
      // let the fade finish, then free the bed and suspend; start() builds the bed again
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 450);
        retireTimers.add(timer);
      });
      if (disposed || running) return;
      current?.bed.stop();
      current = null;
      if (tick) clearInterval(tick);
      tick = null;
      doc.removeEventListener('visibilitychange', onVisibility);
      await c.suspend();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      running = false;
      cancelEntry();
      endMusic(0);
      buffers.clear();
      if (tick) clearInterval(tick);
      tick = null;
      retireTimers.forEach(clearTimeout);
      retireTimers.clear();
      doc.removeEventListener('visibilitychange', onVisibility);
      current?.bed.stop();
      retiring.forEach((l) => l.bed.stop());
      retiring.clear();
      current = null;
      const c = ctx;
      ctx = null;
      master = null;
      ambience = null;
      void c?.close().catch(() => {});
    },
  };
  return engine;
}
