import { Paths } from 'expo-file-system';
import { useEffect, useSyncExternalStore } from 'react';
import type { QueuedEpisode } from '../../reader/audioQueue';
import { keepPlace, markFinished, markUnfinished, parsePlaces, type EpisodePlace } from '../../reader/episodePlaces';
import { readJsonSafely, writeJsonSafely } from '../../media/safeJson';

/**
 * Where each podcast episode stopped (src/reader/episodePlaces.ts has the rules), kept in a file in
 * the documents folder on this phone only. One store for the whole app, so Up Next, a show's list,
 * Continue listening and Watch never disagree about an episode's place.
 */
const FILE = 'episode-places.json';

let places: EpisodePlace[] = [];
let loading: Promise<EpisodePlace[]> | null = null;
let read = false;
const listeners = new Set<() => void>();

function set(next: EpisodePlace[]) {
  if (next === places) return;
  places = next;
  try {
    writeJsonSafely(Paths.document, FILE, next);
  } catch {
    // Still known until the app closes; only the places are lost then.
  }
  for (const l of listeners) l();
}

/** The places as the file holds them, read once. */
export function loadEpisodePlaces(): Promise<EpisodePlace[]> {
  loading ??= (async () => {
    try {
      const kept = parsePlaces(await readJsonSafely(Paths.document, FILE));
      // A place kept before the file was read is newer than the file's.
      places = [...places, ...kept.filter((r) => !places.some((p) => p.feed === r.feed && p.guid === r.guid))];
    } catch {
      // An unreadable file holds no places.
    }
    read = true;
    for (const l of listeners) l();
    return places;
  })();
  return loading;
}

/** The places now, for a caller that isn't rendering (the queue starting an episode). */
export const episodePlacesNow = (): readonly EpisodePlace[] => places;

export function keepEpisodePlace(episode: QueuedEpisode, at: number, duration: number | null) {
  set(keepPlace(places, episode, at, duration, Date.now()));
}

export function finishEpisode(episode: QueuedEpisode, duration: number | null) {
  set(markFinished(places, episode, duration, Date.now()));
}

export function unfinishEpisode(episode: QueuedEpisode) {
  const next = markUnfinished(places, episode);
  if (next.length !== places.length) set(next);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The places, kept up to date as episodes play. */
export function useEpisodePlaces(): readonly EpisodePlace[] {
  useEffect(() => { void loadEpisodePlaces(); }, []);
  return useSyncExternalStore(subscribe, () => places);
}

/** Whether the places have been read from the file, so none of them means none rather than not yet. */
export const useEpisodePlacesRead = (): boolean => useSyncExternalStore(subscribe, () => read);
