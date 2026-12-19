import { Paths } from 'expo-file-system';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { keepVideoPlace, parseVideoPlace, type VideoPlace, type WatchedVideo } from '../../reader/videoPlace';
import { readJsonSafely, writeJsonSafely } from '../../media/safeJson';
import type { useAudioQueue } from '../useAudioQueue';

/**
 * The last video watched and where it stopped (src/reader/videoPlace.ts has the rules), kept in a file
 * in the documents folder on this phone only. The mini player (VideoMiniPlayer) shows it as a way back
 * to Watch. `foreground` is whether it shows instead of Up Next's pill: it does from the moment a video
 * is watched, until Up Next plays something again.
 */
const FILE = 'video-place.json';

/** How often, at most, the place is written while a video plays; leaving Watch writes the latest. */
const KEEP_EVERY_MS = 5000;

type State = { place: VideoPlace | null; foreground: boolean };

let state: State = { place: null, foreground: true };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: State, write: boolean) {
  state = next;
  if (write) {
    try {
      writeJsonSafely(Paths.document, FILE, next.place);
    } catch {
      // Still known until the app closes; only the place is lost then.
    }
  }
  for (const l of listeners) l();
}

/** The place as the file holds it, read once. */
export function loadVideoPlace(): Promise<void> {
  loading ??= (async () => {
    try {
      const read = parseVideoPlace(await readJsonSafely(Paths.document, FILE));
      // A place kept before the file was read is newer than the file's.
      if (read && !state.place) set({ ...state, place: read }, false);
    } catch {
      // An unreadable file holds no place.
    }
  })();
  return loading;
}

function keepVideo(video: WatchedVideo, at: number, duration: number | null) {
  const place = keepVideoPlace(state.place, video, at, duration);
  // A video near its end leaves nothing to go back to; one just started leaves the last place alone.
  if (place === state.place && state.foreground) return;
  set({ place, foreground: true }, place !== state.place);
}

/** The mini player's X: no way back to that video any more. */
export function clearVideoPlace() {
  set({ place: null, foreground: true }, true);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/**
 * The video the mini player takes the learner back to, or null while Up Next's pill shows instead
 * (it plays again) or there is none. Called once, by the tab layout.
 */
export function useVideoPill(audio: Pick<ReturnType<typeof useAudioQueue>, 'playing'>): VideoPlace | null {
  const { place, foreground } = useSyncExternalStore(subscribe, () => state);
  useEffect(() => { void loadVideoPlace(); }, []);
  useEffect(() => {
    if (audio.playing && state.foreground) set({ ...state, foreground: false }, false);
  }, [audio.playing]);
  return foreground ? place : null;
}

/**
 * Keeps where `video` is as Watch plays it: the returned `onTime` is given the player's time, and the
 * latest is written as Watch closes. Null until the screen knows what it is playing.
 */
export function useKeepVideoPlace(video: WatchedVideo | null) {
  const current = useRef(video);
  current.current = video;
  const latest = useRef<{ seconds: number; duration: number | null } | null>(null);
  const keptAt = useRef(0);
  const keep = useCallback(() => {
    const v = current.current;
    const l = latest.current;
    if (v && l) keepVideo(v, l.seconds, l.duration);
  }, []);
  useEffect(() => () => keep(), [keep]);
  return useCallback((ms: number, durationMs?: number) => {
    latest.current = { seconds: ms / 1000, duration: durationMs ? durationMs / 1000 : latest.current?.duration ?? null };
    const now = Date.now();
    if (now - keptAt.current < KEEP_EVERY_MS) return;
    keptAt.current = now;
    keep();
  }, [keep]);
}
