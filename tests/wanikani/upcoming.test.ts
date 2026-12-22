import { describe, expect, it } from 'vitest';
import { UPCOMING_ROWS, upcomingLessons, upcomingReviews } from '../../src/wanikani/upcoming';

const now = new Date(2026, 11, 22, 19, 26);
const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
const saved = now.toISOString();

describe('upcoming reviews', () => {
  it('lists batches soonest first with a running total from those up now', () => {
    const { rows, more, none } = upcomingReviews([{ availableAt: at(23, 7), count: 11 }, { availableAt: at(22, 20), count: 6 }], saved, now, 2);
    expect(rows.map((r) => [r.at.getHours(), r.tomorrow, r.count, r.total])).toEqual([[20, false, 6, 8], [7, true, 11, 19]]);
    expect(more).toBe(0);
    expect(none).toBe(false);
  });

  it('leaves out a batch that has already come up', () => {
    expect(upcomingReviews([{ availableAt: at(22, 19), count: 3 }], saved, now, 0).rows).toEqual([]);
  });

  it('counts the reviews past the last row', () => {
    const batches = Array.from({ length: UPCOMING_ROWS + 2 }, (_, i) => ({ availableAt: at(23, i), count: 2 }));
    const out = upcomingReviews(batches, saved, now, 0);
    expect(out.rows).toHaveLength(UPCOMING_ROWS);
    expect(out.more).toBe(4);
  });

  it('says nothing is coming only from a recent read', () => {
    expect(upcomingReviews([], saved, now, 0).none).toBe(true);
    expect(upcomingReviews([], at(22, 17), now, 0).none).toBe(false);
  });
});

describe('upcoming lessons', () => {
  it('says how many can be done now', () => {
    expect(upcomingLessons(38, 15, 5, 10, null)).toEqual({ label: 'Lessons now', count: 10 });
  });
  it('says tomorrow once today\'s are done', () => {
    expect(upcomingLessons(38, 15, 15, 10, null)).toEqual({ label: 'Lessons tomorrow', count: 15 });
  });
  it('says they are waiting at the Apprentice limit, or with no daily lessons', () => {
    expect(upcomingLessons(38, 15, 0, 25, 25)).toEqual({ label: 'Lessons waiting', count: 38 });
    expect(upcomingLessons(38, 0, 0, 0, null)).toEqual({ label: 'Lessons waiting', count: 38 });
  });
  it('is nothing with no lessons', () => {
    expect(upcomingLessons(0, 15, 0, 0, null)).toBeNull();
  });
});
