import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fsrsParameters, ignoreBeforeMs, memoryStateFromLog, type ReplayRevlog } from '../../src/core/memoryReplay';

/** What Anki 26.09 works out from each history (make-memory-vectors.py). */
interface Vectors {
  weights: Record<string, number[]>;
  historicalRetention: number;
  cases: { name: string; weights: string; ignoreBefore: string | null; nextDayAt: number; revlog: ReplayRevlog[]; state: { stability: number; difficulty: number } | null }[];
}
const V: Vectors = JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'anki', 'memory-vectors.json'), 'utf8'));

describe("a card's memory state from its review log, as Anki works it out", () => {
  for (const c of V.cases) {
    it(`${c.name} (${c.weights}${c.ignoreBefore ? `, ignoring reviews before ${c.ignoreBefore}` : ''})`, () => {
      const got = memoryStateFromLog(c.revlog, {
        weights: V.weights[c.weights], nextDayAtSecs: c.nextDayAt, historicalRetention: V.historicalRetention,
        ignoreBeforeMs: c.ignoreBefore ? ignoreBeforeMs(c.ignoreBefore) : 0,
      });
      if (c.state === null) { expect(got).toBeUndefined(); return; }
      // As the card keeps it: stability to 4 places, difficulty to 3 (rslib's card data).
      expect(got && Number(got.stability.toFixed(4))).toBe(Number(c.state.stability.toFixed(4)));
      expect(got && Number(got.difficulty.toFixed(3))).toBe(Number(c.state.difficulty.toFixed(3)));
      expect(got!.stability).toBeCloseTo(c.state.stability, 4);
    });
  }

  it("fills FSRS-4.5's and FSRS-5's weights out to 21, and uses the defaults for none", () => {
    expect(fsrsParameters(V.weights.fsrs5)).toHaveLength(21);
    expect(fsrsParameters(V.weights.fsrs5).slice(19)).toEqual([0, 0.5]);
    expect(fsrsParameters(V.weights.fsrs45).slice(17)).toEqual([0, 0, 0, 0.5]);
    expect(fsrsParameters([])[20]).toBeCloseTo(0.1542, 6);
    expect(() => fsrsParameters([1, 2, 3])).toThrow();
  });

  it('reads "Ignore reviews before" as midnight UTC', () => {
    expect(ignoreBeforeMs('2026-10-05')).toBe(Date.UTC(2026, 9, 5));
    expect(ignoreBeforeMs('')).toBe(0);
  });
});
