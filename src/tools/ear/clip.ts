import { BOOST_DB, WIDTH_OCTAVES, type EarQuestion, bandById } from './eq';

/**
 * The sound of a Production ear question, made in memory: pink noise from the question's seed,
 * once flat and once with the band turned up, then a plain tone at the band's center to hold on to.
 * The bell filter is the standard "peaking EQ" biquad (Robert Bristow-Johnson's Audio EQ
 * Cookbook), the same one Tinpan's EQ uses (songbook src/core/eq.ts), so a band sounds here as it
 * does there. Mono, 16-bit.
 */

export const SAMPLE_RATE = 22050;
const NOISE_SECONDS = 0.5;
const GAP_SECONDS = 0.3;
const TONE_SECONDS = 0.6;
/** Both halves of the noise are brought to this loudness (RMS), so it's the color that differs, not the volume. */
const LEVEL = 0.12;
const FADE_SECONDS = 0.01;

/** A small seeded random generator (mulberry32): the same seed gives the same noise. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pink noise (Paul Kellet's filter over white noise): equal energy per octave, like most music. */
export function pinkNoise(length: number, random: () => number): Float32Array {
  const out = new Float32Array(length);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < length; i++) {
    const w = random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return out;
}

/** A bell (peaking) filter over `input`: `db` of boost at `hz`, `octaves` wide. */
export function bell(input: Float32Array, hz: number, db: number, octaves: number, rate = SAMPLE_RATE): Float32Array {
  const w0 = (2 * Math.PI * hz) / rate;
  const A = Math.pow(10, db / 40);
  const alpha = Math.sin(w0) * Math.sinh(((Math.LN2 / 2) * octaves * w0) / Math.sin(w0));
  const a0 = 1 + alpha / A;
  const b0 = (1 + alpha * A) / a0;
  const b1 = (-2 * Math.cos(w0)) / a0;
  const b2 = (1 - alpha * A) / a0;
  const a1 = b1;
  const a2 = (1 - alpha / A) / a0;
  const out = new Float32Array(input.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i]!;
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    out[i] = y;
  }
  return out;
}

export function rms(x: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += x[i]! * x[i]!;
  return Math.sqrt(sum / Math.max(1, x.length));
}

/** `x` scaled to the given RMS, with a short fade at each end so it starts and stops without a click. */
export function leveled(x: Float32Array, level: number, rate = SAMPLE_RATE): Float32Array {
  const gain = level / (rms(x) || 1);
  const fade = Math.floor(FADE_SECONDS * rate);
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const edge = Math.min(1, i / fade, (x.length - 1 - i) / fade);
    out[i] = x[i]! * gain * edge;
  }
  return out;
}

/** A sine at `hz` with the same loudness and fade. */
export function tone(hz: number, seconds: number, rate = SAMPLE_RATE): Float32Array {
  const raw = new Float32Array(Math.floor(seconds * rate));
  for (let i = 0; i < raw.length; i++) raw[i] = Math.sin((2 * Math.PI * hz * i) / rate);
  return leveled(raw, LEVEL, rate);
}

/** Samples laid end to end. */
export function joined(parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** The two halves of a question, the same noise flat and then turned up, each at the same loudness. */
export function questionNoise(q: EarQuestion, rate = SAMPLE_RATE): { flat: Float32Array; boosted: Float32Array } {
  const band = bandById(q.band);
  const noise = pinkNoise(Math.floor(NOISE_SECONDS * rate), seeded(q.seed));
  return { flat: leveled(noise, LEVEL, rate), boosted: leveled(bell(noise, band.hz, BOOST_DB, WIDTH_OCTAVES, rate), LEVEL, rate) };
}

/** The question as it's played: flat, a gap, then turned up. */
export function questionClip(q: EarQuestion): Float32Array {
  const { flat, boosted } = questionNoise(q);
  return joined([flat, new Float32Array(Math.floor(GAP_SECONDS * SAMPLE_RATE)), boosted]);
}

/** The tone at the band's center, played after the answer. */
export function anchorClip(q: EarQuestion): Float32Array {
  return tone(bandById(q.band).hz, TONE_SECONDS);
}

/** Mono 16-bit PCM in a WAV file. */
export function wavBytes(samples: Float32Array, rate = SAMPLE_RATE): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)); };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i]!)) * 32767), true);
  return bytes;
}
