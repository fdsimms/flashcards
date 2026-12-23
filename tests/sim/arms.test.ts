import { describe, expect, it } from 'vitest';
import { FROM_ZERO_NEW_PER_DAY } from '../../src/core/fromZero';
import { ARMS, run, type Arm } from '../../sim/arms';
import { wordList } from '../../sim/wordList';

const arm = (id: string): Arm => ARMS.find((a) => a.id === id)!;
const words = wordList('pl', []);

describe('a simulated run', () => {
  it('gives the same result for the same seed', () => {
    const once = run(arm('review-15'), words, { days: 2 });
    expect(run(arm('review-15'), words, { days: 2 })).toEqual(once);
    expect(run(arm('review-15'), words, { days: 2, seed: 2 })).not.toEqual(once);
  });

  it('starts no more than the deck’s new cards a day, words first', () => {
    const { days } = run(arm('review-15'), words, { days: 5 });
    for (const d of days) expect(Object.values(d.started).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(FROM_ZERO_NEW_PER_DAY);
    expect(days[0].started).toEqual({ word: FROM_ZERO_NEW_PER_DAY });
  });

  it('stops when the study time is up, with the rest left for tomorrow', () => {
    const { days } = run(arm('review-60'), words, { days: 2, minutes: 10 });
    for (const d of days) expect(d.minutes).toBeLessThan(12);
    expect(days[0].freshLeft).toBeGreaterThan(0);
  });

  it('does something beside cards when it follows the plan', () => {
    const { days } = run(arm('plan-15'), words, { days: 3 });
    expect(days.some((d) => d.done!.some((k) => k !== 'reviews' && k !== 'new'))).toBe(true);
  });
});
