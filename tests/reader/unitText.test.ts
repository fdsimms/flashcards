import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ReaderText } from '../../src/reader/api';
import { isUnitText, linesToHear, OPENING_LINES, openingQuestions, readingQuestions, showsAnswerLine, UNIT_QUESTIONS } from '../../src/reader/unitText';
import { PART_QUESTIONS } from '../../src/tools/unitCheck';

const question = (line: number, n = line) => ({
  line, question: `ข้อ ${n}`, english: `Question ${n}?`, answer: 0,
  choices: ['right', 'wrong a', 'wrong b', 'wrong c'].map((e) => ({ text: `ก${e}`, english: `${e} ${n}` })),
});
const line = (n: number, over: object = {}) => ({ speaker: 'A' as const, english: `Line ${n} says`, audio: true, words: ['ก', 'ข', 'ค'].map((w) => ({ text: `${w}${n}`, status: 'known' as const, gloss: null, stretch: false, deck: true, grammar: null })), ...over });
const text = (over: Partial<ReaderText> = {}): ReaderText => ({
  id: 1, topicId: 1, title: 'On the platform', coverage: 0.95, stretch: [], roles: {}, form: 'dialogue', language: 'th', grammar: [], unit: 'th-family',
  lines: Array.from({ length: 8 }, (_, i) => line(i)), questions: [5, 0, 6, 1, 7, 2].map((n) => question(n)), ...over,
} as ReaderText);

describe('a text written for a course unit', () => {
  it('is one with a unit, opened as new', () => {
    expect(isUnitText(text(), false)).toBe(true);
    expect(isUnitText(text(), true)).toBe(false);
    expect([isUnitText(text({ unit: '' }), false), isUnitText(text({ unit: undefined }), false)]).toEqual([false, false]);
  });

  it('is heard, and asked about, for as many lines as the server writes questions on', () => {
    const python = readFileSync(join(__dirname, '../../server/reader/src/franki_reader/course_unit.py'), 'utf8');
    expect(Number(/^OPENING_LINES = (\d+)$/m.exec(python)?.[1])).toBe(OPENING_LINES);
    expect(UNIT_QUESTIONS).toBe(PART_QUESTIONS);
  });

  it('hides only its opening to be heard first, unless every text is', () => {
    const lines = (t: ReaderText, review: boolean, all: boolean) => linesToHear(t, review, all).map((l) => l.english);
    expect(lines(text(), false, false)).toEqual(['Line 0 says', 'Line 1 says', 'Line 2 says']);
    expect(lines(text(), false, true)).toHaveLength(8);
    expect(lines(text({ unit: '' }), false, false)).toHaveLength(8);
    expect(lines(text(), true, false)).toHaveLength(8);
  });

  it('asks about its opening by ear, and about the rest once read', () => {
    const opening = openingQuestions(text(), () => 0);
    expect(opening.map((q) => q.line).sort()).toEqual([0, 1, 2]);
    for (const q of opening) expect(q.choices[q.answer].english).toMatch(/^right/);
    const reading = readingQuestions(text(), () => 0);
    expect(reading.map((q) => q.line).sort()).toEqual([5, 6, 7]);
    expect(reading.every((q) => q.kind === 'text')).toBe(true);
  });

  it('asks what was said in the opening lines where the text has too few questions on them', () => {
    const opening = openingQuestions(text({ questions: [question(1)] }), () => 0.3);
    expect(opening.map((q) => [q.key.split(':')[0], q.line])).toEqual([['text', 1], ['heard', 0], ['heard', 2]]);
    expect(opening[1].english).toBe('What did you hear in line 1?');
    expect(opening[1].choices).toHaveLength(4);
    expect(opening[1].choices[opening[1].answer].english).toBe('Line 0 says');
    expect(new Set(opening[1].choices.map((c) => c.english)).size).toBe(4);
    // A line with no recording was never heard.
    const silent = text({ questions: [], lines: text().lines.map((l, i) => (i === 0 ? { ...l, audio: false } : l)) });
    expect(openingQuestions(silent).map((q) => q.line)).toEqual([1, 2]);
    // Too few different lines to choose between.
    expect(openingQuestions(text({ questions: [], lines: [line(0), line(1), line(2)] }))).toEqual([]);
  });

  it('plays lines from after the opening when it has too few questions on the rest', () => {
    const reading = readingQuestions(text({ questions: [question(0), question(6)] }), () => 0.5);
    expect(reading).toHaveLength(UNIT_QUESTIONS);
    expect(reading.map((q) => q.kind)).toEqual(['text', 'listen', 'listen']);
    expect(reading.every((q) => q.line >= OPENING_LINES)).toBe(true);
  });

  it("shows an answered question's line, unless the next question is on it too", () => {
    const [a, b] = openingQuestions(text({ questions: [question(1, 1), question(1, 9), question(2)] }), () => 0).filter((q) => q.line === 1);
    expect([showsAnswerLine([a, b], 0), showsAnswerLine([a, b], 1)]).toEqual([false, true]);
  });
});
