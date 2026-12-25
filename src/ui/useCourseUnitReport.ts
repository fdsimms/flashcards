import { useEffect, useRef } from 'react';
import type { Api, Language } from '../reader/api';
import type { CourseProgress } from '../tools/courses';
import { unitToSend } from '../tools/unitStory';
import { useOffline } from './connection';

/**
 * Tells the server which course unit is under way in each language and the words being studied in it (`unitToSend`), so the
 * next episode of that language's story is written with them. Sent from Today, whenever it changed since it was last sent.
 * A send that fails is tried again the next time the courses are read or the phone is back online, and nothing says so:
 * all it costs is an episode without the unit's newest words. A server older than units answers that it has no such
 * address, which is the same.
 */
export function useCourseUnitReport(api: Api | null, courses: readonly CourseProgress[] | undefined): void {
  const offline = useOffline();
  const sent = useRef<{ api: Api | null; units: Map<Language, string> }>({ api: null, units: new Map() });
  useEffect(() => {
    if (!api || offline || !courses) return;
    // Another server knows nothing of what the last one was told.
    if (sent.current.api !== api) sent.current = { api, units: new Map() };
    const { units } = sent.current;
    for (const p of courses) {
      const unit = unitToSend(p);
      const key = JSON.stringify(unit);
      if (units.get(p.language) === key) continue;
      units.set(p.language, key);
      api.setCourseUnit(p.language, unit).catch(() => { if (units.get(p.language) === key) units.delete(p.language); });
    }
  }, [api, offline, courses]);
}
