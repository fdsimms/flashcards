import { GRAMMAR_STEP_PREFIX } from '../../core/skillTag';
import { unitTitle } from '../courseCard';
import type { CourseCardState, CourseProgress } from '../courses';
import { courseUnitOf } from '../courses';
import type { Language } from '../../reader/api';

/**
 * Where the learner is with the book's points, read from the language's course and its grammar cards
 * (src/tools/courses.ts): nothing about it is kept, and reading a page changes none of it.
 */

export interface PointPlace {
  point: string;
  /** learning: its card is in their reviews. next: the next lesson to come. */
  state: 'learning' | 'next';
}

const pointStates = (course: CourseProgress) => course.units.flatMap((u) => u.points);

/** How many points being learned are listed: the latest, since the earlier ones are nearer to known. */
const LEARNING_SHOWN = 3;

/** The points being learned, latest first, and the next one to come. Empty with no course, or with every point learned. */
export function whereYouAre(course: CourseProgress | undefined): PointPlace[] {
  if (!course) return [];
  const states = pointStates(course);
  const learning = states.filter((p) => p.state === 'learning').reverse().slice(0, LEARNING_SHOWN);
  const next = states.find((p) => p.state === 'new' || p.state === 'waiting');
  return [
    ...learning.map((p): PointPlace => ({ point: p.point, state: 'learning' })),
    ...(next ? [{ point: next.point, state: 'next' as const }] : []),
  ];
}

export const PLACE_LINES: Readonly<Record<PointPlace['state'], string>> = {
  learning: 'Its card is in your reviews',
  next: 'Your next grammar lesson',
};

/** What a point's card is doing, under its unit. One still to come has no line. */
const CARD_LINES: Partial<Record<CourseCardState, string>> = {
  learning: "You're learning it now.",
  settled: "You've learned it.",
  stopped: 'You stopped its card.',
};

/**
 * The unit that teaches a point and what its card is doing, as lines under a page's name. It's the only place a page
 * says how well the point is known: a tag beside it, for how texts use the point, disagreed with it. None for a point
 * the course doesn't teach.
 */
export function unitLines(language: Language, point: string, course: CourseProgress | undefined): string[] {
  const at = courseUnitOf(language, `${GRAMMAR_STEP_PREFIX}${point}`);
  const unit = at === undefined ? undefined : course?.units[at];
  if (!course || at === undefined || !unit) return [];
  const state = unit.points.find((p) => p.point === point)?.state;
  const card = state && CARD_LINES[state];
  return [unitTitle(course, at), ...(card ? [card] : [])];
}
