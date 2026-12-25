import { useCallback, useEffect, useState } from 'react';
import type { Api, Language } from '../reader/api';
import type { StoryNow } from '../tools/unitStory';
import { useOffline } from './connection';
import { downloads } from './reader/readerDownloads';
import { useReadWhileShown } from './useReadWhileShown';

/** How often the shelf is read again while an episode is being written. */
const POLL_MS = 10_000;

/**
 * The story of a course's language, for its unit's page (unitStory.ts): null with none, undefined while it isn't known.
 * It starts from the shelf as last read, so the page opens on the episode instead of changing to it a moment later, and
 * is read again each time the page comes into view. Offline it's only a story whose next episode is on the phone, since
 * nothing else about it can be opened. Asking about one language writes nothing (`Api.shelf`).
 */
export function useCourseStory(api: Api | null, language: Language): StoryNow {
  const offline = useOffline();
  const [got, setGot] = useState<{ language: Language; story: StoryNow }>(() => ({ language, story: downloads.get().shelves[language]?.story }));
  const read = useCallback(() => {
    if (!api) return;
    let live = true;
    api.shelf(language).then((shelf) => { if (live) setGot({ language, story: shelf.story }); }, () => undefined);
    return () => { live = false; };
  }, [api, language]);
  useReadWhileShown(read);
  const story = api && got.language === language ? got.story : undefined;
  const writing = !!story?.writing && !story.next;
  useEffect(() => {
    if (!writing || offline) return;
    let stop: (() => void) | undefined;
    const timer = setInterval(() => { stop?.(); stop = read(); }, POLL_MS);
    return () => { clearInterval(timer); stop?.(); };
  }, [writing, offline, read]);
  return offline && !story?.next ? undefined : story;
}
