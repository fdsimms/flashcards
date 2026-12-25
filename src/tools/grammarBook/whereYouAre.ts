import { GRAMMAR_STEP_PREFIX } from '../../core/skillTag';
import { unitTitle } from '../courseCard';
import type { CourseProgress } from '../courses';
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

/**
 * The unit that teaches a point, as lines under a page's name. How well it's known isn't said here: the page's tag says
 * that from the card's FSRS memory (`GrammarCardState`), and a second answer from the course, which goes by the next
 * review's date, disagreed with it. Only a card the learner stopped gets a line. None for a point the course doesn't teach.
 */
export function unitLines(language: Language, point: string, course: CourseProgress | undefined): string[] {
  const at = courseUnitOf(language, `${GRAMMAR_STEP_PREFIX}${point}`);
  const unit = at === undefined ? undefined : course?.units[at];
  if (!course || at === undefined || !unit) return [];
  const stopped = unit.points.some((p) => p.point === point && p.state === 'stopped');
  return [unitTitle(course, at), ...(stopped ? ['You stopped its card.'] : [])];
}
