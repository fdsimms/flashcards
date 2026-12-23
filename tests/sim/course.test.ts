import { describe, expect, it } from 'vitest';
import { COURSES } from '../../src/tools/courses';
import { readyBy } from '../../sim/course';
import { wordList } from '../../sim/wordList';

describe('the words of the Polish course', () => {
  const rows = readyBy(wordList('pl', []));

  it('are enough, by its own unit, for every grammar and sentence card a unit teaches to start', () => {
    // A card waits for five words that fit it, so one short of them starts units late however fast anyone studies.
    expect(rows.filter((r) => r.ready === undefined || r.ready > r.unit).map((r) => `Unit ${r.unit + 1} ${r.id}: ${r.have}`)).toEqual([]);
  });

  it('are read for every point and frame the course has', () => {
    expect(rows).toHaveLength(COURSES.pl!.flatMap((u) => [...u.points, ...(u.frames ?? [])]).length);
  });
});
