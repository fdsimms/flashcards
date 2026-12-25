import { SAMPLE_RATE } from '../ear/clip';
import type { Sound } from './questions';

/**
 * Ear training's sounds as samples, on the soft voice Tinpan plays them on (songbook src/core/synth.ts, `playNotes`):
 * a sine with a little of the octave and the twelfth over it, up in 15 ms and falling away over about 150. Each tone
 * is added on its own, reading the wave from a table, since the phone's engine works the samples out far slower than a
 * computer does: a generator, so it's run in slices (`inSlices`) and a tap in between isn't held up.
 */

const TABLE_SIZE = 2048;
const TABLE = Float32Array.from({ length: TABLE_SIZE }, (_, i) => {
  const p = (2 * Math.PI * i) / TABLE_SIZE;
  return Math.sin(p) + 0.25 * Math.sin(2 * p) + 0.1 * Math.sin(3 * p);
});

const ATTACK = 0.015;
const RELEASE = 0.15;
/** Seconds the end is faded over: a note still falling away there would stop with a click. */
const END_FADE = 0.03;
/** The loudest sample. */
const PEAK = 0.8;
/** Samples between two yields: about a tenth of a second of one tone. */
const PIECE = 2048;

export function* earSamples(sound: Sound, rate = SAMPLE_RATE): Generator<void, Float32Array> {
  const out = new Float32Array(Math.ceil(sound.duration * rate));
  const up = 1 - Math.exp(-1 / (ATTACK * rate));
  const down = Math.exp(-1 / (RELEASE * rate));
  for (const t of sound.tones) {
    const pitch = (440 * Math.pow(2, (t.midi - 69) / 12) * TABLE_SIZE) / rate;
    // A quiet note in a chord is brought up a little, so it's still heard.
    const level = Math.pow(t.level, 0.6);
    const from = Math.round(t.at * rate);
    const held = Math.min(out.length, Math.round((t.at + t.length) * rate));
    let phase = 0;
    let env = 0;
    for (let i = from; i < out.length;) {
      const stop = Math.min(out.length, i + PIECE);
      for (; i < stop; i++) {
        env = i < held ? env + (level - env) * up : env * down;
        out[i] += TABLE[phase | 0] * env;
        phase += pitch;
        if (phase >= TABLE_SIZE) phase -= TABLE_SIZE;
      }
      yield;
      if (i >= held && env < 1e-3) break;
    }
  }
  const fade = Math.min(out.length, Math.round(END_FADE * rate));
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  let top = 0;
  for (let i = 0; i < out.length; i++) if (Math.abs(out[i]) > top) top = Math.abs(out[i]);
  yield;
  if (top > 0) for (let i = 0; i < out.length; i++) out[i] *= PEAK / top;
  return out;
}
