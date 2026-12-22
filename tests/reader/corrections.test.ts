import { describe, expect, it } from 'vitest';
import type { Correction } from '../../src/reader/api';
import { chanceLine, correctionLines, KEPT_DAYS, KEPT_LINE_CHARS, KEPT_LINES_MAX, keptLine, outcomeLine, outcomesOf, parseKept, themeCorrections, type KeptCorrection } from '../../src/reader/corrections';

const NOW = new Date(2026, 11, 22, 12).getTime();
const DAY = 24 * 60 * 60 * 1000;
const kept = (said: string, at = NOW, over: Partial<KeptCorrection> = {}): KeptCorrection => ({ language: 'th', said, corrected: `${said}!`, at, ...over });
const correction = (id: number, written = 'a'): Correction => ({ id, source: 'situations', name: 'Word order', written, corrected: `${written}!`, note: '', at: new Date(NOW - id * DAY).toISOString() });

describe('what shows before and after a scene', () => {
  it('says how many Claude gives a chance to use', () => {
    expect(chanceLine(1)).toBe('Claude will give you a chance to use it.');
    expect(chanceLine(2)).toBe('Claude will give you a chance to use both.');
  });
  it('pairs each one shown with how it went, in the order shown', () => {
    const shown = [correction(4), correction(7), correction(9)];
    const got = outcomesOf(shown, [{ id: 7, outcome: 'missed' }, { id: 4, outcome: 'right' }]);
    expect(got.map((o) => [o.correction.id, o.outcome])).toEqual([[4, 'right'], [7, 'missed']]);
    // An older server says nothing about them.
    expect(outcomesOf(shown, undefined)).toEqual([]);
  });
  it('says how many are on the Mistakes page', () => {
    expect(keptLine(1)).toBe('1 correction kept in Mistakes.');
    expect(keptLine(3)).toBe('3 corrections kept in Mistakes.');
  });
  it('says which come back', () => {
    expect(outcomeLine('right')).not.toMatch(/comes back/);
    expect(outcomeLine('missed')).toMatch(/comes back/);
    expect(outcomeLine('unused')).toMatch(/comes back/);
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
