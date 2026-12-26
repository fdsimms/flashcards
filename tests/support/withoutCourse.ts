import type { Language } from '../../src/reader/api';
import { COURSES } from '../../src/tools/courses';

/** Runs a check as if a language had no course, so what the app does without one stays tested though every language with cards has one. */
export function withoutCourse(language: Language, check: () => void): void {
  const courses = COURSES as Partial<Record<Language, unknown>>;
  const kept = courses[language];
  // Set aside and not deleted, which would move it to the end of the list for the next file's tests.
  courses[language] = undefined;
  try { check(); } finally { courses[language] = kept; }
}
