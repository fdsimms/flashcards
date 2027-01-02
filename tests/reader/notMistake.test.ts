import { describe, expect, it } from 'vitest';
import type { SituationFeedback } from '../../src/reader/api';
import { lineCorrected, lineRight, linesRight, withDismissed, withWent } from '../../src/reader/notMistake';

const line = (index: number, verdict: string, correction?: number) => ({ index, verdict, corrected: 'c', note: 'n', ...(correction ? { correction } : {}) }) as SituationFeedback['lines'][number];
const feedback: SituationFeedback = {
  lines: [line(1, 'right'), line(3, 'wrong', 11), line(5, 'almost', 12)], words: [], kept: 2,
  earlier: [{ id: 4, outcome: 'missed', right: 0, of: 3, days: 0, by: 11 }, { id: 5, outcome: 'right', right: 1, of: 3, days: 3 }],
};

describe('a correction said to be no mistake', () => {
  it('makes its line right, and takes it off the ones kept', () => {
    const got = withDismissed(feedback, 11, true);
    expect(got.lines.map(lineRight)).toEqual([true, true, false]);
    expect([linesRight(feedback), linesRight(got), got.kept]).toEqual([1, 2, 1]);
    // The line keeps what Claude said of it, so that taking this back shows it again.
    expect(got.lines[1]).toEqual({ ...feedback.lines[1], dismissed: true });
    const back = withDismissed(got, 11, false);
    expect([linesRight(back), back.kept]).toEqual([1, 2]);
  });

  it('counts a line right when only the phone got it wrong, and still shows its correction', () => {
    const phone = { ...line(7, 'almost'), only_misheard: true };
    expect([lineRight(phone), lineCorrected(phone)]).toEqual([true, true]);
    expect([lineRight(line(7, 'almost')), lineCorrected(line(7, 'right'))]).toEqual([false, false]);
  });

  it('changes nothing said twice, or of a line that has none', () => {
    const once = withDismissed(feedback, 11, true);
    expect(withDismissed(once, 11, true)).toBe(once);
    expect(withDismissed(feedback, 99, true)).toBe(feedback);
    expect(withDismissed(feedback, 11, false)).toBe(feedback);
  });

  it("puts right the mistake from before that it had started over, as the server says, and no other's", () => {
    const got = withWent(feedback, [{ id: 4, outcome: 'unused', right: 2, of: 3, days: 0 }]);
    expect(got.earlier).toEqual([{ id: 4, outcome: 'unused', right: 2, of: 3, days: 0 }, feedback.earlier![1]]);
    expect(withWent(feedback, [])).toBe(feedback);
    expect(withWent({ ...feedback, earlier: undefined }, [{ id: 4, outcome: 'right' }]).earlier).toBeUndefined();
  });
});
