import { useEffect, useMemo, useState } from 'react';
import type { Card, Note } from '../core/types';
import { coursesIn, type CourseProgress } from '../tools/courses';
import { useApp } from './AppContext';
import { loadSettledOnce } from './settledOnce';
import { useCollection } from './useCrams';

/**
 * Each language course in a collection read (`useCollection`), from the cards and what the review logs say of them
 * (src/tools/courses.ts). Undefined until both are read, so a screen waits rather than showing an earlier unit first.
 * Today reads the collection once and hands it to every card that needs it.
 */
export function useCoursesIn(collection: { notes: Note[]; cards: Card[]; loaded: boolean }): CourseProgress[] | undefined {
  const { repo } = useApp();
  const { notes, cards, loaded } = collection;
  const [once, setOnce] = useState<ReadonlySet<string>>();
  useEffect(() => {
    if (!loaded) return;
    let live = true;
    // Kept as the same set when nothing in it changed, so the courses aren't worked out twice each time the screen is opened.
    const keep = (next: ReadonlySet<string>) => { if (live) setOnce((was) => (was && was.size === next.size && [...next].every((id) => was.has(id)) ? was : next)); };
    // Without the logs, a course is read from the cards as they stand.
    loadSettledOnce(repo, cards).then(keep, () => { if (live) setOnce((was) => was ?? new Set()); });
    return () => { live = false; };
  }, [repo, cards, loaded]);
  return useMemo(() => (loaded && once ? coursesIn(notes, cards, once) : undefined), [notes, cards, loaded, once]);
}

/** Each language course in the collection, read again whenever the collection is; undefined until it has been. */
export function useCourses(): CourseProgress[] | undefined {
  const { repo } = useApp();
  return useCoursesIn(useCollection(repo));
}
