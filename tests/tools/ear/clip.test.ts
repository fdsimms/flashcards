import { describe, expect, it } from 'vitest';
import { anchorClip, bell, pinkNoise, questionClip, questionNoise, rms, SAMPLE_RATE, seeded, wavBytes } from '../../../src/tools/ear/clip';
import { BANDS, BOOST_DB } from '../../../src/tools/ear/eq';

/** The energy of `x` at one frequency (Goertzel), in dB. */
function powerDb(x: Float32Array, hz: number): number {
  const w = (2 * Math.PI * hz) / SAMPLE_RATE;
  const k = 2 * Math.cos(w);
  let s1 = 0, s2 = 0;
  for (let i = 0; i < x.length; i++) { const s = x[i]! + k * s1 - s2; s2 = s1; s1 = s; }
  return 10 * Math.log10((s1 * s1 + s2 * s2 - k * s1 * s2) / x.length ** 2 + 1e-20);
}

describe('the sound of a question', () => {
  it('makes the same noise from the same seed and different noise from another', () => {
    const a = pinkNoise(1000, seeded(5));
    expect(Array.from(pinkNoise(1000, seeded(5)))).toEqual(Array.from(a));
    expect(Array.from(pinkNoise(1000, seeded(6)))).not.toEqual(Array.from(a));
  });

  it('turns the chosen band up by about the boost and leaves far-off frequencies alone', () => {
    const noise = pinkNoise(SAMPLE_RATE * 4, seeded(1));
    for (const b of BANDS) {
      const out = bell(noise, b.hz, BOOST_DB, 2);
      expect(powerDb(out, b.hz) - powerDb(noise, b.hz)).toBeGreaterThan(BOOST_DB - 2);
      expect(powerDb(out, b.hz) - powerDb(noise, b.hz)).toBeLessThan(BOOST_DB + 2);
    }
    // Two octaves wide at 125 Hz doesn't reach 5 kHz.
    expect(Math.abs(powerDb(bell(noise, 125, BOOST_DB, 2), 5000) - powerDb(noise, 5000))).toBeLessThan(1);
  });

  it('plays both halves at the same loudness, so only the color differs', () => {
    const { flat, boosted } = questionNoise({ band: 'mid', seed: 3 });
    expect(rms(boosted) / rms(flat)).toBeCloseTo(1, 1);
  });

  it('lays the clip out as flat noise, a gap, then boosted noise, quiet at both ends', () => {
    const clip = questionClip({ band: 'low', seed: 2 });
    expect(clip.length).toBeGreaterThan(SAMPLE_RATE * 1.2);
    expect(Math.abs(clip[0]!)).toBeLessThan(0.01);
    expect(Math.abs(clip[clip.length - 1]!)).toBeLessThan(0.01);
    const middle = clip.slice(Math.floor(clip.length / 2) - 100, Math.floor(clip.length / 2) + 100);
    expect(rms(middle)).toBe(0);
    expect(Math.max(...clip.map(Math.abs))).toBeLessThan(1);
  });

  it('plays a tone at the band\'s center', () => {
    const tone = anchorClip({ band: 'high', seed: 1 });
    expect(powerDb(tone, 4000)).toBeGreaterThan(powerDb(tone, 2000) + 30);
  });

  it('writes a mono 16-bit WAV', () => {
    const bytes = wavBytes(new Float32Array([0, 1, -1]));
    const view = new DataView(bytes.buffer);
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...bytes.slice(8, 12))).toBe('WAVE');
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(SAMPLE_RATE);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(6);
    expect([view.getInt16(44, true), view.getInt16(46, true), view.getInt16(48, true)]).toEqual([0, 32767, -32767]);
    expect(bytes.length).toBe(50);
  });
});
