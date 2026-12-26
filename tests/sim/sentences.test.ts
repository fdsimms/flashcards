import { describe, expect, it } from 'vitest';
import type { Language } from '../../src/reader/api';
import { COURSES } from '../../src/tools/courses';
import { sentencesFor, unitSentences, wordsWithNoFacts } from '../../sim/sentences';
import { wordsByUnit } from '../../sim/course';
import { wordFactsFor, wordList } from '../../sim/wordList';

const LANGUAGES = Object.keys(COURSES) as Language[];
const words = (language: Language) => wordsByUnit(language, wordList(language, []));
const headings = (lines: string[], mark: string) => lines.filter((l) => l.startsWith(`${mark} `));

describe('the sentences a course asks', () => {
  it.each(LANGUAGES)('has a heading for every unit, grammar point and sentence card of the %s course', (language) => {
    const { ok, lines } = sentencesFor([language]);
    expect(ok).toBe(true);
    expect(headings(lines, '#')).toEqual(COURSES[language]!.map((u, i) => `# Unit ${i + 1}: ${u.title}`));
    expect(headings(lines, '##').map((l) => l.slice(3, l.indexOf(': ')))).toEqual(COURSES[language]!.flatMap((u) => [...u.points, ...(u.frames ?? [])]));
  });

  it('prints one unit alone, the same as in the whole course', () => {
    const whole = sentencesFor(['pl']).lines;
    const one = sentencesFor(['pl', '--unit', '8']).lines;
    expect(headings(one, '#')).toEqual(['# Unit 8: Work']);
    expect(whole.slice(whole.indexOf(one[0]), whole.indexOf('# Unit 9: ' + COURSES.pl![8].title))).toEqual(one);
  });

  it('prints the same thing twice, so two runs can be compared', () => {
    expect(sentencesFor(['th'])).toEqual(sentencesFor(['th']));
  });

  it('says a verb with its own English, not a stand-in', () => {
    const { lines } = sentencesFor(['th', '--unit', '6']);
    expect(lines).toContain("I'm going to open it. | จะเปิดครับ");
    expect(sentencesFor(['th']).lines.filter((l) => /\b(do|doing|did|done) (it|a thing)\b/.test(l))).toEqual([]);
  });

  it('uses only words taught by the end of the unit', () => {
    const known = words('pl');
    const count = (unit: number) => unitSentences('pl', 7, known[unit]).flatMap((a) => a.frames).flatMap((f) => f.sentences).length;
    expect(count(0)).toBeLessThan(count(7));
    expect(count(7)).toBeLessThan(count(23));
    const printed = sentencesFor(['pl', '--unit', '8']).lines.filter((l) => l.includes(' | '));
    expect(printed).toHaveLength(count(7));
  });

  it('marks the sentences that join a grammar card later, and keeps them after its first ones', () => {
    const asked = LANGUAGES.flatMap((l) => COURSES[l]!.flatMap((_, i) => unitSentences(l, i, [])));
    const later = asked.filter((a) => a.frames.some((f) => f.later));
    expect(later.length).toBeGreaterThan(0);
    for (const { frames } of later) expect(frames.map((f) => f.later)).toEqual(frames.map((f) => f.later).sort());
    const lines = LANGUAGES.flatMap((l) => sentencesFor([l]).lines);
    expect(lines.filter((l) => l.startsWith('### ') && l.endsWith('(once the card has settled)'))).toHaveLength(asked.flatMap((a) => a.frames).filter((f) => f.later).length);
  });

  it('names the words it has no facts for, up to the unit asked for', () => {
    const facts = new Map(wordFactsFor('pl')!);
    const [first] = COURSES.pl![0].words[0];
    const [third] = COURSES.pl![2].words[0];
    facts.delete(first);
    facts.delete(third);
    expect(wordsWithNoFacts('pl', 1, facts)).toEqual([first]);
    expect(wordsWithNoFacts('pl', 2, facts)).toEqual([first, third]);
  });
});

describe('asked for something there isn’t', () => {
  it('lists the courses', () => {
    for (const args of [[], ['xx'], ['constructor']]) {
      const { ok, lines } = sentencesFor(args);
      expect(ok).toBe(false);
      expect(lines.slice(1).map((l) => l.trim().split(' ')[0])).toEqual(LANGUAGES);
    }
    expect(sentencesFor(['xx']).lines[0]).toBe('There is no course for "xx". The courses:');
  });

  it('lists the units', () => {
    for (const unit of ['0', '99', 'six', '6.5', '-1', undefined]) {
      const { ok, lines } = sentencesFor(['th', '--unit', ...(unit === undefined ? [] : [unit])]);
      expect(ok).toBe(false);
      expect(lines[0]).toBe(unit === undefined ? 'Which unit? One of:' : `The Thai course has no unit "${unit}". Its units:`);
      expect(lines.slice(1)).toEqual(COURSES.th!.map((u, i) => `  ${String(i + 1).padStart(2)}  ${u.title}`));
    }
  });

  it('names an option it doesn’t have', () => {
    for (const args of [['--units', '6'], ['6'], ['--unit', '6', '7'], ['--unit=6']]) {
      const { ok, lines } = sentencesFor(['th', ...args]);
      expect(ok).toBe(false);
      expect(lines).toEqual([`There is no "${args[2] ?? args[0]}" here. It is: npm run sim -- sentences th [--unit <number>]`]);
    }
  });
});
