import { GRAMMAR_STEP_PREFIX } from '../../core/skillTag';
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

/** Every point whose card is being learned: its row in the contents says Learning, whatever Read & Listen's texts do with it. */
export const learningPoints = (course: CourseProgress | undefined): ReadonlySet<string> => new Set(course ? pointStates(course).filter((p) => p.state === 'learning').map((p) => p.point) : []);

const pointState = (course: CourseProgress | undefined, point: string): CourseCardState | undefined => (course ? pointStates(course).find((p) => p.point === point)?.state : undefined);

/** Where a point is in the course and what its card is doing, as a line under a page's name. Undefined for one the course doesn't teach. */
export function unitLine(language: Language, point: string, course: CourseProgress | undefined): string | undefined {
  const at = courseUnitOf(language, `${GRAMMAR_STEP_PREFIX}${point}`);
  const unit = at === undefined ? undefined : course?.units[at]?.unit;
  if (at === undefined || !unit) return undefined;
  const where = `Unit ${at + 1}, ${unit.title}`;
  const state = pointState(course, point);
  if (state === 'settled') return `You learned it in ${where}.`;
  if (state === 'learning') return `You're learning it now, in ${where}.`;
  if (state === 'stopped') return `It's in ${where}. You stopped its card.`;
  return `You'll learn it in ${where}.`;
}
