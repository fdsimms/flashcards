import { describe, expect, it } from 'vitest';
import { endCounts, FINISHED_MIN_SECONDS, finishedWithin, reachedEnd } from '../../src/reader/finished';

describe('reachedEnd', () => {
  it('counts the last 5% of a long one', () => {
    // 2 hours: the last 6 minutes.
    expect(finishedWithin(7200)).toBe(360);
    expect(reachedEnd(6839, 7200)).toBe(false);
    expect(reachedEnd(6840, 7200)).toBe(true);
  });

  it('counts at least the last 30 seconds of a short one', () => {
    // 5 minutes: 5% is 15 seconds, so the 30-second floor applies.
    expect(finishedWithin(300)).toBe(FINISHED_MIN_SECONDS);
    expect(reachedEnd(269, 300)).toBe(false);
    expect(reachedEnd(270, 300)).toBe(true);
  });

  it('does not count starting it, or a position with no known length', () => {
    expect(reachedEnd(0, 1200)).toBe(false);
    expect(reachedEnd(12, 1200)).toBe(false);
    expect(reachedEnd(5000, null)).toBe(false);
    expect(reachedEnd(5000, 0)).toBe(false);
  });
});

describe('endCounts', () => {
  it('trusts an end reported near the end', () => {
    expect(endCounts(1190, 1200)).toBe(true);
  });

  it('ignores an end reported after a short play', () => {
    expect(endCounts(40, 1200)).toBe(false);
  });

  it('trusts the report when no length is known', () => {
    expect(endCounts(40, null)).toBe(true);
    expect(endCounts(40, 0)).toBe(true);
  });
});
