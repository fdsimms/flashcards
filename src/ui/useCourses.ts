import { useMemo } from 'react';
import type { Card, Note } from '../core/types';
import { coursesIn, type CourseProgress } from '../tools/courses';
import { useApp } from './AppContext';
import { useCollection } from './useCrams';

/** Each language course in a collection read (`useCollection`), as the cards stand (src/tools/courses.ts). Today reads the collection once and hands it to every card that needs it. */
export function useCoursesIn(collection: { notes: Note[]; cards: Card[] }): CourseProgress[] {
  const { notes, cards } = collection;
  return useMemo(() => coursesIn(notes, cards), [notes, cards]);
}

/** Each language course in the collection as the cards stand, read again whenever the collection is. */
export function useCourses(): CourseProgress[] {
  const { repo } = useApp();
  return useCoursesIn(useCollection(repo));
}
