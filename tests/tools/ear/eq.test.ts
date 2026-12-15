import { describe, expect, it } from 'vitest';
import { BANDS, BOOST_DB, boostCurve, CURVE_FROM_HZ, CURVE_TO_HZ, drawEar, earPatterns, questionKey, roundResults, weakestBand, type EarAnswer } from '../../../src/tools/ear/eq';

const seq = (...values: number[]) => { let i = 0; return () => values[i++ % values.length]!; };

describe('Production ear questions', () => {
  it('never asks the previous band again, and covers every band', () => {
    for (const band of BANDS) {
      for (const r of [0, 0.3, 0.6, 0.99]) expect(drawEar(band.id, seq(r, 0.5)).band).not.toBe(band.id);
    }
    const seen = new Set([0, 0.4, 0.8].map((r) => drawEar(undefined, seq(r, 0.5)).band));
    expect(seen.size).toBe(3);
  });

  it('keeps the same noise for a seed', () => {
    expect(drawEar(undefined, seq(0.1, 0.25))).toEqual(drawEar(undefined, seq(0.1, 0.25)));
  });

  it('tallies a miss against its band', () => {
    expect(earPatterns({ band: 'mid', seed: 1 })).toEqual(['band:mid']);
    expect(questionKey({ band: 'mid', seed: 99 })).toBe('mid');
  });
});

describe('a round', () => {
  const a = (band: EarAnswer['band'], right: boolean): EarAnswer => ({ band, right });

  it('lists each band asked, the weakest first', () => {
    const results = roundResults([a('low', true), a('mid', false), a('mid', true), a('high', false), a('high', false)]);
    expect(results.map((r) => [r.band, r.right, r.asked])).toEqual([['high', 0, 2], ['mid', 1, 2], ['low', 1, 1]]);
    expect(weakestBand(results)?.band).toBe('high');
  });

  it('leaves out a band not asked and offers no weakest band when all were right', () => {
    const results = roundResults([a('low', true), a('low', true)]);
    expect(results.map((r) => r.band)).toEqual(['low']);
    expect(weakestBand(results)).toBeUndefined();
    expect(weakestBand([])).toBeUndefined();
  });
});

describe('the curve after an answer', () => {
  it('peaks at the boost over the band and falls away on both sides', () => {
    for (const b of BANDS) {
      const curve = boostCurve(b.id);
      const top = curve.reduce((m, p) => (p.db > m.db ? p : m));
      expect(top.db).toBeGreaterThan(BOOST_DB * 0.95);
      const at = (Math.log2(b.hz) - Math.log2(CURVE_FROM_HZ)) / (Math.log2(CURVE_TO_HZ) - Math.log2(CURVE_FROM_HZ));
      expect(Math.abs(top.at - at)).toBeLessThan(0.03);
      expect(curve[0]!.db).toBeLessThan(BOOST_DB * 0.5);
    }
    expect(boostCurve('low')[47]!.db).toBeLessThan(0.1);
    expect(boostCurve('high')[0]!.db).toBeLessThan(0.1);
  });
});
