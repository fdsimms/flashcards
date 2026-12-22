import { describe, expect, it } from 'vitest';
import { shiftWeek, studyWeekStart } from '../../src/core/week';
import { dayText, earHeadline, earRows, speedSummary, speedText, speedTop, type Speed } from '../../src/reader/ability';

const speeds = (...v: number[]): Speed[] => v.map((words_a_minute, i) => ({ day: `2026-12-${String(i + 1).padStart(2, '0')}`, words_a_minute }));
// Tuesday 22 December 2026: its study week starts Monday the 21st.
const WEEK = studyWeekStart(new Date(2026, 11, 22, 12), 4);
const mondayOf = (ago: number) => shiftWeek(WEEK, -ago, 4);

describe('reading speed', () => {
  it('compares the middle of the latest texts with the ones before', () => {
    const fifteen = speeds(25.9, 13.2, 23.3, 24.3, 18.7, 12.8, 23.3, 17, 28.2, 38.6, 28.4, 40.5, 29.6, 28.1, 18.9);
    expect(speedSummary(fifteen)).toEqual({
      now: 28, before: 21, latest: 7,
      text: 'The middle of your last 7 texts, including time spent looking words up. It was 21 for the 8 before.',
    });
  });

  it('says one figure until there are texts enough for two, and none for a couple of texts', () => {
    expect(speedSummary(speeds(20, 30, 40, 50, 60))).toEqual({ now: 40, before: undefined, latest: 5, text: 'The middle of your last 5 texts, including time spent looking words up.' });
    expect(speedSummary(speeds(20, 30, 40, 50, 60, 70))).toMatchObject({ now: 60, before: 30, latest: 3 });
    expect(speedSummary(speeds(20, 30))).toBeUndefined();
    expect(speedSummary([])).toBeUndefined();
  });

  it('names a dot by its study day, and fits the chart to the fastest', () => {
    expect(speedText({ day: '2026-12-09', words_a_minute: 17.04 })).toBe('Dec 9: 17 words a minute');
    expect(dayText('2026-01-31')).toBe('Jan 31');
    expect(speedTop(speeds(12, 40.5))).toBe(50);
    expect(speedTop(speeds(12, 18))).toBe(20);
    expect(speedTop(speeds(290))).toBe(300);
  });
});

describe('understood by ear', () => {
  const week = (weeks_ago: number, right: number, asked = 5) => ({ weeks_ago, right, asked });

  it("says the latest week's score and which week it was", () => {
    expect(earHeadline([week(3, 3), week(1, 4)], mondayOf)).toEqual({ figure: '4 of 5', of: 'questions right last week' });
    expect(earHeadline([week(0, 1, 1)], mondayOf)).toEqual({ figure: '1 of 1', of: 'question right this week' });
    expect(earHeadline([week(3, 2)], mondayOf)?.of).toBe('questions right in the week of Nov 30');
    expect(earHeadline([], mondayOf)).toBeUndefined();
  });

  it('lists the last four weeks with questions, oldest first', () => {
    expect(earRows([week(6, 1), week(4, 3), week(3, 2), week(2, 4), week(1, 4)], mondayOf).map((r) => [r.label, r.right])).toEqual([
      ['Week of Nov 23', 3], ['Week of Nov 30', 2], ['Week of Dec 7', 4], ['Week of Dec 14', 4],
    ]);
  });
});
