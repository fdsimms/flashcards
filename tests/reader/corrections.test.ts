import { describe, expect, it } from 'vitest';
import type { Correction, EarlierOutcome, SituationFeedback } from '../../src/reader/api';
import { broughtBack, chanceLine, correctionLines, getRightTitle, KEPT_DAYS, KEPT_LINE_CHARS, KEPT_LINES_MAX, keptLine, outcomeLine, outcomesOf, parseKept, themeCorrections, timesLine, toBring, type KeptCorrection } from '../../src/reader/corrections';

const NOW = new Date(2026, 11, 22, 12).getTime();
const DAY = 24 * 60 * 60 * 1000;
const kept = (said: string, at = NOW, over: Partial<KeptCorrection> = {}): KeptCorrection => ({ language: 'th', said, corrected: `${said}!`, at, ...over });
const correction = (id: number, written = 'a', over: Partial<Correction> = {}): Correction => ({ id, source: 'situations', name: 'Word order', written, corrected: `${written}!`, note: '', at: new Date(NOW - id * DAY).toISOString(), ...over });

describe('what a conversation brings back', () => {
  const list = [correction(1), correction(2, 'b', { right: 0 }), correction(3, 'c', { right: 1 }), correction(4), correction(5, 'e', { right: 2 }), correction(6, 'f', { right: 1 })];
  it('shows two not said right yet, and keeps two said right before for the end', () => {
    const back = broughtBack(list);
    expect([back.shown, back.hidden].map((l) => l.map((c) => c.id))).toEqual([[1, 2], [3, 5]]);
  });
  it('is sent both, but for one said to be no mistake', () => {
    expect(toBring(broughtBack(list), new Set([2])).map((c) => c.id)).toEqual([1, 3, 5]);
  });
  it('says how they get said, and how often the mistake was made', () => {
    expect([0, 1, 2].map(getRightTitle)).toEqual(['Nothing to get right this time', 'Get this right this time', 'Get these right this time']);
    expect(chanceLine(1)).toBe("The other person will try to ask you something that you can answer with this. They won't tell you when.");
    expect(chanceLine(2, true)).toBe("Someone will try to ask you something tonight that you can answer with each of these. They won't tell you when.");
    expect([undefined, 1, 2, 3].map((times) => timesLine({ times }))).toEqual([undefined, undefined, "You've made this kind of mistake twice.", "You've made this kind of mistake 3 times."]);
  });
});

describe('how each went', () => {
  const answer = (earlier: EarlierOutcome[] | undefined, lines: Partial<SituationFeedback['lines'][number]>[] = []) => ({ earlier, lines: lines as SituationFeedback['lines'] });
  const line = (right: number, went: Omit<EarlierOutcome, 'id'>) => outcomeLine({ correction: correction(1, 'a', { right }), went: { id: 1, of: 3, ...went } });

  it('pairs each one brought back with how it went, in the order it was sent', () => {
    const got = outcomesOf([correction(4), correction(7), correction(9)], answer([{ id: 7, outcome: 'missed' }, { id: 4, outcome: 'right' }]));
    expect(got.map((o) => [o.correction.id, o.went.outcome])).toEqual([[4, 'right'], [7, 'missed']]);
    // An older server says nothing about them.
    expect(outcomesOf([correction(4)], answer(undefined))).toEqual([]);
  });
  it("doesn't give away one to say from memory that never came up", () => {
    const earlier = [correction(1, 'a', { right: 0 }), correction(2, 'b', { right: 1 })];
    expect(outcomesOf(earlier, answer([{ id: 1, outcome: 'unused' }, { id: 2, outcome: 'unused' }])).map((o) => o.correction.id)).toEqual([1]);
  });
  it('leaves out one missed again only in a line that was no mistake', () => {
    const went: EarlierOutcome[] = [{ id: 1, outcome: 'missed', by: 8 }];
    expect(outcomesOf([correction(1)], answer(went, [{ index: 1, correction: 8 }]))).toHaveLength(1);
    expect(outcomesOf([correction(1)], answer(went, [{ index: 1, correction: 8, dismissed: true }]))).toEqual([]);
    // From an older server, which doesn't say which line it was.
    expect(outcomesOf([correction(1)], answer([{ id: 1, outcome: 'missed' }], [{ index: 1, dismissed: true }]))).toHaveLength(1);
  });
  it('says when it comes back, and that the third day right is the last', () => {
    expect(line(0, { outcome: 'right', right: 1, days: 3 })).toBe("Right this time. It comes back in a few days, and you won't see it first.");
    expect(line(1, { outcome: 'right', right: 2, days: 10 })).toBe('Right again. It comes back once more, in about 10 days.');
    expect(line(2, { outcome: 'right', right: 3, days: undefined })).toBe("Right 3 times. You've fixed this one.");
    expect(line(0, { outcome: 'missed', right: 0, days: 0 })).toBe('You missed it again. It comes back next time.');
    expect(line(2, { outcome: 'missed', right: 0, days: 0 })).toContain('it starts over');
    expect(line(0, { outcome: 'unused', right: 0, days: 0 })).toBe("It didn't come up. It comes first next time.");
  });
  it('says only what an older server does', () => {
    expect(outcomeLine({ correction: correction(1), went: { id: 1, outcome: 'right' } })).toBe('You got it right this time.');
    expect(outcomeLine({ correction: correction(1), went: { id: 1, outcome: 'missed' } })).toMatch(/comes back next time/);
  });
  it('says how many are on the Mistakes page', () => {
    expect(keptLine(1)).toBe('1 correction kept in Mistakes.');
    expect(keptLine(3)).toBe('3 corrections kept in Mistakes.');
  });
});

describe('what the theme ideas are told', () => {
  it("takes the server's and the phone's own for the language, the newest first, within the limit", () => {
    const phone = [kept('on the phone', NOW - 1000), kept('polish', NOW, { language: 'pl' }), kept('faded', NOW - KEPT_DAYS * DAY)];
    const server = Array.from({ length: 6 }, (_, i) => correction(i + 1, `server ${i}`));
    const lines = correctionLines(themeCorrections(server, phone, 'th', NOW));
    expect(lines).toHaveLength(KEPT_LINES_MAX);
    expect(lines[0]).toBe('Mistake in a conversation: said "on the phone", corrected to "on the phone!"');
    expect(lines[1]).toContain('server 0');
    expect(lines.join('')).not.toMatch(/polish|faded/);
    expect(correctionLines([])).toEqual([]);
  });
  it('keeps each line within what the server takes', () => {
    expect(correctionLines([kept('x'.repeat(300))])[0]).toHaveLength(KEPT_LINE_CHARS);
  });
});

describe('parseKept', () => {
  it('reads a saved list and drops what is not a correction', () => {
    const good = kept('a');
    expect(parseKept(JSON.parse(JSON.stringify([good, { said: 'x' }, 4, null])))).toEqual([good]);
    expect(parseKept(null)).toEqual([]);
    expect(parseKept({})).toEqual([]);
  });
});
