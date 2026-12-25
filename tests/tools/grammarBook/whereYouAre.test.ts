import { expect, it } from 'vitest';
import { COURSES, type CourseCardState, type CourseProgress } from '../../../src/tools/courses';
import { learningPoints, unitLine, whereYouAre } from '../../../src/tools/grammarBook/whereYouAre';

/** The Polish course with these points' cards in these states, every other one waiting. */
function course(states: Record<string, CourseCardState>): CourseProgress {
  return {
    language: 'pl', deck: 'Polski', current: 0,
    units: COURSES.pl!.map((unit) => ({ unit, words: [], points: unit.points.map((point) => ({ point, state: states[point] ?? 'waiting' })), frames: [], inDeck: 0, started: 0, settled: 0, done: false })),
  };
}
const order = COURSES.pl!.flatMap((u) => u.points);

it('lists what is being learned, the latest first, then the next lesson', () => {
  const [a, b, d] = order;
  expect(whereYouAre(course({ [a]: 'learning', [b]: 'learning' }))).toEqual([{ point: b, state: 'learning' }, { point: a, state: 'learning' }, { point: d, state: 'next' }]);
  expect(whereYouAre(undefined)).toEqual([]);
  expect(whereYouAre(course(Object.fromEntries(order.map((p) => [p, 'settled' as const]))))).toEqual([]);
});

it('knows every point being learned, past the few it lists', () => {
  const five = order.slice(0, 5);
  expect([...learningPoints(course({ ...Object.fromEntries(five.map((p) => [p, 'learning' as const])), [order[5]]: 'settled' }))]).toEqual(five);
  expect(learningPoints(undefined).size).toBe(0);
});

it('says which unit teaches a point, and where its card is', () => {
  const at = COURSES.pl!.findIndex((u) => u.points.includes('pl.genitive'));
  const where = `Unit ${at + 1}, ${COURSES.pl![at].title}`;
  expect(unitLine('pl', 'pl.genitive', course({}))).toBe(`You'll learn it in ${where}.`);
  expect(unitLine('pl', 'pl.genitive', course({ 'pl.genitive': 'learning' }))).toBe(`You're learning it now, in ${where}.`);
  expect(unitLine('pl', 'pl.genitive', course({ 'pl.genitive': 'settled' }))).toBe(`You learned it in ${where}.`);
  expect(unitLine('pl', 'pl.book.gender', course({}))).toBeUndefined();
  expect(unitLine('pl', 'pl.genitive', undefined)).toBeUndefined();
});
