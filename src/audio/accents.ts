// One-shot accents generated from code (D-029), used until a recording is registered. Betal's laugh and the
// child's breath have no entry: a synthetic laugh would spoil the moment, and the breath is a silence.
import { noiseBuffer } from './synth';

type Accent = (ctx: BaseAudioContext, out: AudioNode, at: number, rng: () => number) => void;

function envelope(ctx: BaseAudioContext, out: AudioNode, at: number, peak: number, attack: number, dur: number): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(peak, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0005, at + dur);
  gain.connect(out);
  return gain;
}

/** Band-passed noise whose pitch moves from `from` to `to`. */
function hiss(ctx: BaseAudioContext, out: AudioNode, at: number, dur: number, from: number, to: number, q: number, peak: number, attack: number): void {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = q;
  band.frequency.setValueAtTime(from, at);
  band.frequency.exponentialRampToValueAtTime(to, at + dur);
  source.connect(band).connect(envelope(ctx, out, at, peak, attack, dur));
  source.start(at, 0, dur + 0.02);
}

function tone(ctx: BaseAudioContext, out: AudioNode, at: number, dur: number, from: number, to: number, type: OscillatorType, peak: number, attack: number): void {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.linearRampToValueAtTime(to, at + dur);
  osc.connect(envelope(ctx, out, at, peak, attack, dur));
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

export const ACCENTS: Record<string, Accent> = {
  // dry, uneven clicks, then a long breath
  'betal-rattle': (ctx, out, at, rng) => {
    let t = at;
    for (let i = 0; i < 14; i++) {
      hiss(ctx, out, t, 0.035, 2600 + rng() * 900, 1800, 5, 3, 0.003);
      t += 0.045 + rng() * 0.05;
    }
    hiss(ctx, out, t + 0.1, 1.1, 700, 420, 1.2, 0.9, 0.45);
  },
  'wind-rush': (ctx, out, at) => {
    hiss(ctx, out, at, 1.2, 250, 1600, 0.9, 2.2, 0.8);
    hiss(ctx, out, at + 0.9, 1.6, 1500, 200, 0.9, 1.6, 0.15);
  },
  // two slow, strained pulls
  'rope-creak': (ctx, out, at, rng) => {
    for (const start of [0, 1.3]) {
      for (let i = 0; i < 9; i++) {
        const t = at + start + i * (0.05 + rng() * 0.03);
        tone(ctx, out, t, 0.06, 150 + i * 9, 130 + i * 9, 'sawtooth', 0.17, 0.008);
      }
    }
  },
  // a stone striking marble and settling
  'gem-fall': (ctx, out, at) => {
    [0, 0.28, 0.46, 0.57].forEach((start, i) => {
      for (const f of [2093, 3322, 4978]) tone(ctx, out, at + start, 0.7 - i * 0.12, f, f, 'sine', 0.12 / (i + 1), 0.004);
    });
  },
  conch: (ctx, out, at) => {
    tone(ctx, out, at, 2.8, 262, 294, 'triangle', 0.22, 0.7);
    tone(ctx, out, at, 2.8, 525, 589, 'sine', 0.1, 0.9);
  },
};
