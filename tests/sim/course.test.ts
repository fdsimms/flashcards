import { describe, expect, it } from 'vitest';
import type { Language } from '../../src/reader/api';
import { COURSES } from '../../src/tools/courses';
import { readyBy } from '../../sim/course';
import { wordList } from '../../sim/wordList';

/** Cards that start late all the same. Exact, so an entry goes once its unit has the words. */
const LATE: Partial<Record<Language, string[]>> = {
  // Its one sentence is "Have fun ...!", and by Festivals the course has three verbs that fit it (watch, read, take photos).
  th: ['Unit 21 th.wish: 3, enough by Unit 22'],
};

describe.each(Object.keys(COURSES) as Language[])('the words of the %s course', (language) => {
  const rows = readyBy(language, wordList(language, []));

  it('are enough, by its own unit, for every grammar and sentence card a unit teaches to start', () => {
    // A card waits for five words that fit it, so one short of them starts units late however fast anyone studies.
    expect(rows.filter((r) => r.ready === undefined || r.ready > r.unit).map((r) => `Unit ${r.unit + 1} ${r.id}: ${r.have}, enough by ${r.ready === undefined ? 'no unit' : `Unit ${r.ready + 1}`}`)).toEqual(LATE[language] ?? []);
  });

  it('are read for every point and frame the course has', () => {
    expect(rows).toHaveLength(COURSES[language]!.flatMap((u) => [...u.points, ...(u.frames ?? [])]).length);
  });
});
