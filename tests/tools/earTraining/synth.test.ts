import { describe, expect, it } from 'vitest';
import { atOnce } from '../../../src/core/slices';
import { SAMPLE_RATE, seeded } from '../../../src/tools/ear/clip';
import { earRound, questionSound } from '../../../src/tools/earTraining/questions';
import { earSamples } from '../../../src/tools/earTraining/synth';

/** How much of `midi`'s own pitch is in `x` between two times. */
function power(x: Float32Array, midi: number, from: number, to: number): number {
  const w = (2 * Math.PI * 440 * 2 ** ((midi - 69) / 12)) / SAMPLE_RATE;
  let re = 0, im = 0;
  for (let i = Math.round(from * SAMPLE_RATE); i < Math.round(to * SAMPLE_RATE); i++) { re += x[i] * Math.cos(w * i); im += x[i] * Math.sin(w * i); }
  return Math.hypot(re, im);
}

describe('earSamples', () => {
  it('sounds each tone at its own pitch, when it is held and not before', () => {
    const x = atOnce(earSamples({ tones: [{ midi: 60, at: 0, length: 0.5, level: 0.9 }, { midi: 67, at: 0.7, length: 0.5, level: 0.9 }], duration: 1.7 }));
    expect(power(x, 60, 0.1, 0.4)).toBeGreaterThan(10 * power(x, 67, 0.1, 0.4));
    expect(power(x, 67, 0.8, 1.1)).toBeGreaterThan(10 * power(x, 60, 0.8, 1.1));
  });

  it('is as long as the sound, never clips, and starts and ends in silence', () => {
    const sound = questionSound(earRound('chords', 3, seeded(2))[0]);
    const x = atOnce(earSamples(sound));
    expect(x).toHaveLength(Math.ceil(sound.duration * SAMPLE_RATE));
    expect(x.reduce((top, v) => Math.max(top, Math.abs(v)), 0)).toBeCloseTo(0.8, 3);
    expect(Math.abs(x[0])).toBeLessThan(0.01);
    expect(Math.abs(x[x.length - 1])).toBeLessThan(0.001);
  });

  it('stops often enough to be done in slices', () => {
    const steps = earSamples(questionSound(earRound('chords', 0, seeded(2))[0]));
    let pieces = 0;
    while (!steps.next().done) pieces++;
    expect(pieces).toBeGreaterThan(80);
  });
});
