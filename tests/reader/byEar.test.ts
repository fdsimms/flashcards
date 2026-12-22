import { describe, expect, it } from 'vitest';
import type { ReaderText } from '../../src/reader/api';
import { barWidths, earQuestions, earResult, isEarText, knownShare } from '../../src/reader/byEar';
import { startSession, toLog } from '../../src/reader/session';

const question = (n: number) => ({
  line: n, question: `ข้อ ${n}`, english: `Question ${n}?`, answer: 0,
  choices: ['right', 'wrong a', 'wrong b', 'wrong c'].map((e) => ({ text: `ก${e}`, english: `${e} ${n}` })),
});
const line = (text: string) => ({ speaker: 'A' as const, english: 'x', audio: true, words: [{ text, status: 'known' as const, gloss: null, stretch: false, deck: true, grammar: null }] });
const text = (over: Partial<ReaderText> = {}): ReaderText => ({
  id: 1, topicId: 1, title: 'At the stall', coverage: 0.98, stretch: [], roles: {}, form: 'dialogue', language: 'th', grammar: [], reason: 'ear',
  lines: [line('สวัสดี'), line('เอา'), line('ไม่เอาครับขอบคุณครับ')], questions: [question(0), question(1), question(2)], ...over,
} as ReaderText);

describe('an easy text to listen to', () => {
  it('is one written for it, opened as new', () => {
    expect(isEarText(text(), false)).toBe(true);
    expect(isEarText(text(), true)).toBe(false);
    expect(isEarText(text({ reason: 'asked' }), false)).toBe(false);
  });

  it("asks all the text's own questions, and only those", () => {
    const asked = earQuestions(text(), () => 0);
    expect(asked.map((q) => q.english)).toEqual(['Question 0?', 'Question 1?', 'Question 2?']);
    for (const q of asked) expect(q.choices[q.answer].english).toMatch(/^right/);
    expect(earQuestions(text({ questions: [] }))).toEqual([]);
  });

  it('says how it went, with the line that has each one missed', () => {
    const asked = earQuestions(text(), () => 0);
    const all = Object.fromEntries(asked.map((q) => [q.key, q.answer]));
    expect(earResult(asked, all)).toEqual({ right: 3, asked: 3, headline: 'You got it by ear', missed: [] });
    // "I don't know" counts as asked and missed.
    const result = earResult(asked, { ...all, [asked[2].key]: null });
    expect(result).toMatchObject({ right: 2, asked: 3, headline: '2 of 3 by ear' });
    expect(result.missed).toEqual([{ key: asked[2].key, question: 'Question 2?', answer: 'right 2', line: 2 }]);
  });

  it('logs the result with the reading, apart from the check after it', () => {
    const log = toLog(startSession(text(), 0), 1000, true, null, { right: 2, asked: 3 });
    expect(log).toMatchObject({ ear_right: 2, ear_asked: 3 });
    expect(log).not.toHaveProperty('check_right');
    expect(toLog(startSession(text(), 0), 1000, true)).not.toHaveProperty('ear_right');
  });

  it('draws a longer bar for a line that says more', () => {
    const [short, shorter, long] = barWidths(text().lines);
    expect(long).toBe(1);
    expect(shorter).toBeLessThan(short);
    expect(shorter).toBeGreaterThanOrEqual(0.35);
    expect(barWidths([])).toEqual([]);
  });

  it('says how much of it is known', () => {
    expect(knownShare(0.978)).toBe('98% of its words are ones you know');
  });
});
