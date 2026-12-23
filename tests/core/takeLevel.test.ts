import { describe, expect, it } from 'vitest';
import { leveled, readWav, speechDb, writeWav, type Take } from '../../src/core/takeLevel';

const RATE = 48_000;

/** A made-up voice: a buzz at a voice's pitch that swells and fades with each syllable, with a room's hiss under it. */
function voice(o: { seconds?: number; level?: number; hiss?: number; pauseFrom?: number; pauseTo?: number } = {}): Take {
  const samples = new Float32Array(Math.round(RATE * (o.seconds ?? 2)));
  let seed = 7;
  for (let i = 0; i < samples.length; i++) {
    const t = i / RATE;
    seed = (seed * 16807) % 2147483647;
    const hiss = (seed / 2147483647 - 0.5) * (o.hiss ?? 0.0002);
    const quiet = t >= (o.pauseFrom ?? Infinity) && t < (o.pauseTo ?? Infinity);
    const syllable = Math.max(0, Math.sin(2 * Math.PI * 2.5 * t)) ** 2;
    const buzz = [1, 2, 3, 4, 5].reduce((sum, k) => sum + Math.sin(2 * Math.PI * 130 * k * t) / k, 0);
    samples[i] = hiss + (quiet ? 0 : syllable * buzz * (o.level ?? 0.01));
  }
  return { rate: RATE, samples };
}
const peak = (t: Take) => t.samples.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

describe('leveled', () => {
  it('brings a take that could barely be heard up to the recordings', () => {
    const take = voice({ level: 0.01 });
    expect(speechDb(take)).toBeLessThan(-40);
    const out = leveled(take);
    expect(speechDb(out)).toBeGreaterThan(-19);
    expect(speechDb(out)).toBeLessThan(-15);
    expect(peak(out)).toBeLessThanOrEqual(0.89);
  });

  it('gives takes of any loudness the same one', () => {
    const at = [0.008, 0.02, 0.1, 0.4].map((level) => speechDb(leveled(voice({ level }))));
    expect(Math.max(...at) - Math.min(...at)).toBeLessThan(1.5);
  });

  it('goes by the speech, not the pause in the middle of it', () => {
    const steady = speechDb(leveled(voice({ seconds: 2 })));
    const thinking = leveled(voice({ seconds: 8, pauseFrom: 1, pauseTo: 7 }));
    expect(Math.abs(speechDb(thinking) - steady)).toBeLessThan(1.5);
  });

  it('leaves a take with nothing said in it alone, and never raises a room past 36 dB', () => {
    const nothing = voice({ level: 0 });
    expect(leveled(nothing)).toBe(nothing);
    expect(leveled({ rate: RATE, samples: new Float32Array(0) }).samples).toHaveLength(0);
    const far = voice({ level: 0.0015 });
    expect(peak(leveled(far)) / peak(far)).toBeLessThanOrEqual(10 ** (36 / 20) + 0.01);
  });

  it('holds down a knock without a click or turning the words around it down', () => {
    const take = voice({ level: 0.02 });
    take.samples[RATE] = 0.9;
    const out = leveled(take);
    expect(peak(out)).toBeLessThanOrEqual(0.89);
    // A tenth of a second away the gain is what it is everywhere else.
    const gainAt = (s: number) => {
      const from = Math.round(s * RATE);
      let i = from;
      for (let k = from; k < from + 2000; k++) if (Math.abs(take.samples[k]) > Math.abs(take.samples[i])) i = k;
      return out.samples[i] / take.samples[i];
    };
    expect(gainAt(0.1)).toBeCloseTo(gainAt(1.3), 1);
  });
});

describe('WAV files', () => {
  const take = voice({ seconds: 0.1, level: 0.2 });

  it('reads back what it writes', () => {
    const back = readWav(writeWav(take));
    expect(back?.rate).toBe(RATE);
    expect(back?.samples).toHaveLength(take.samples.length);
    for (let i = 0; i < take.samples.length; i += 97) expect(back!.samples[i]).toBeCloseTo(take.samples[i], 3);
  });

  /** A file as iOS writes one: padding before the sound, floats, the long form of the format. */
  function apple(samples: readonly number[], o: { channels?: number; extensible?: boolean; dataSize?: number } = {}) {
    const fmt = o.extensible ? 40 : 16;
    const bytes = new Uint8Array(12 + 8 + 5 + 1 + 8 + fmt + 8 + samples.length * 4);
    const v = new DataView(bytes.buffer);
    const tag = (at: number, t: string) => [...t].forEach((ch, i) => { bytes[at + i] = ch.charCodeAt(0); });
    tag(0, 'RIFF'); v.setUint32(4, bytes.length - 8, true); tag(8, 'WAVE');
    tag(12, 'FLLR'); v.setUint32(16, 5, true);
    const f = 26;
    tag(f, 'fmt '); v.setUint32(f + 4, fmt, true);
    v.setUint16(f + 8, o.extensible ? 0xfffe : 3, true);
    v.setUint16(f + 10, o.channels ?? 1, true);
    v.setUint32(f + 12, 44_100, true);
    v.setUint16(f + 22, 32, true);
    if (o.extensible) v.setUint16(f + 32, 3, true);
    const d = f + 8 + fmt;
    tag(d, 'data'); v.setUint32(d + 4, o.dataSize ?? samples.length * 4, true);
    samples.forEach((s, i) => v.setFloat32(d + 8 + i * 4, s, true));
    return bytes;
  }

  it('reads the floats the recognizer leaves, past the padding and in either form', () => {
    for (const extensible of [false, true]) {
      const got = readWav(apple([0.5, -0.25, 0], { extensible }));
      expect(got?.rate).toBe(44_100);
      expect([...got!.samples]).toEqual([0.5, -0.25, 0]);
    }
  });

  it('folds two channels to one, and stops at the end of a file cut short', () => {
    expect([...readWav(apple([0.5, 0.25, -0.5, 0], { channels: 2 }))!.samples]).toEqual([0.375, -0.25]);
    expect(readWav(apple([0.5, 0.25], { dataSize: 4000 }))!.samples).toHaveLength(2);
  });

  it('turns away anything else', () => {
    expect(readWav(new Uint8Array(4))).toBeNull();
    expect(readWav(new TextEncoder().encode('....ftypM4A isn\'t a WAV file'))).toBeNull();
    const eight = writeWav(take);
    new DataView(eight.buffer).setUint16(34, 8, true);
    expect(readWav(eight)).toBeNull();
  });
});
