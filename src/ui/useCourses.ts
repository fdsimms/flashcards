import { useMemo } from 'react';
import { coursesIn, type CourseProgress } from '../tools/courses';
import { useApp } from './AppContext';
import { useCollection } from './useCrams';

/** Each language course in the collection as the cards stand (src/tools/courses.ts), read again whenever the collection is. */
export function useCourses(): CourseProgress[] {
  const { repo } = useApp();
  const { notes, cards } = useCollection(repo);
  return useMemo(() => coursesIn(notes, cards), [notes, cards]);
}
