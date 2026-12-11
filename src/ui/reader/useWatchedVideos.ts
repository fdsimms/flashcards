import { Paths } from 'expo-file-system';
import { useEffect, useSyncExternalStore } from 'react';
import { parseWatchedMarks, withWatchedMark } from '../../reader/videoMarks';
import { readJsonSafely, writeJsonSafely } from '../../media/safeJson';

/**
 * The videos marked watched by hand (src/reader/videoMarks.ts has the rules), kept in a file in the
 * documents folder on this phone only. One store for the whole app, so a video marked in one
 * playlist reads Watched in every list that has it.
 */
const FILE = 'watched-videos.json';

let marks: string[] = [];
let asSet: ReadonlySet<string> = new Set();
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: string[]) {
  marks = next;
  asSet = new Set(next);
  try {
    writeJsonSafely(Paths.document, FILE, next);
  } catch {
    // Still known until the app closes; only the marks are lost then.
  }
  for (const l of listeners) l();
}

function load(): Promise<void> {
  loading ??= (async () => {
    try {
      const read = parseWatchedMarks(await readJsonSafely(Paths.document, FILE));
      // A mark made before the file was read is newer than the file's.
      marks = [...read.filter((id) => !marks.includes(id)), ...marks];
      asSet = new Set(marks);
      for (const l of listeners) l();
    } catch {
      // An unreadable file keeps nothing.
    }
  })();
  return loading;
}

export const setVideoWatched = (id: string, on: boolean) => set(withWatchedMark(marks, id, on));

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The ids of the videos marked watched, kept up to date as they change. */
export function useWatchedVideos(): ReadonlySet<string> {
  useEffect(() => { void load(); }, []);
  return useSyncExternalStore(subscribe, () => asSet);
}
