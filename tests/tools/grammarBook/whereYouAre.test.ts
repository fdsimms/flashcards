import { expect, it } from 'vitest';
import { COURSES, type CourseCardState, type CourseProgress } from '../../../src/tools/courses';
import { unitLines, whereYouAre } from '../../../src/tools/grammarBook/whereYouAre';

/** The Polish course with these points' cards in these states, every other one waiting. */
function course(states: Record<string, CourseCardState>): CourseProgress {
  return {
    language: 'pl', deck: 'Polski', current: 0,
    units: COURSES.pl!.map((unit) => ({ unit, words: [], points: unit.points.map((point) => ({ point, state: states[point] ?? 'waiting' })), frames: [], talks: [], inDeck: 0, started: 0, settled: 0, done: false })),
  };
}
const order = COURSES.pl!.flatMap((u) => u.points);

it('lists what is being learned, the latest first, then the next lesson', () => {
  const [a, b, d] = order;
  expect(whereYouAre(course({ [a]: 'learning', [b]: 'learning' }))).toEqual([{ point: b, state: 'learning' }, { point: a, state: 'learning' }, { point: d, state: 'next' }]);
  expect(whereYouAre(undefined)).toEqual([]);
  expect(whereYouAre(course(Object.fromEntries(order.map((p) => [p, 'settled' as const]))))).toEqual([]);
});

it('names the unit that teaches a point, and what its card is doing on a line of its own', () => {
  const at = COURSES.pl!.findIndex((u) => u.points.includes('pl.genitive'));
  const unit = `Unit ${at + 1}: ${COURSES.pl![at].title}`;
  for (const state of ['none', 'waiting', 'new'] as const) expect(unitLines('pl', 'pl.genitive', course({ 'pl.genitive': state }))).toEqual([unit]);
  expect(unitLines('pl', 'pl.genitive', course({ 'pl.genitive': 'learning' }))).toEqual([unit, "You're learning it now."]);
  expect(unitLines('pl', 'pl.genitive', course({ 'pl.genitive': 'settled' }))).toEqual([unit, "You've learned it."]);
  expect(unitLines('pl', 'pl.genitive', course({ 'pl.genitive': 'stopped' }))).toEqual([unit, 'You stopped its card.']);
  expect(unitLines('pl', 'pl.book.gender', course({}))).toEqual([]);
  expect(unitLines('pl', 'pl.genitive', undefined)).toEqual([]);
});
