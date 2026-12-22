import { Paths } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { isVideoTime, keepVideoPlace, parseVideoFile, videoPlaceOf, videoShare, videoStartAt, type VideoPlace, type WatchedVideo } from '../../reader/videoPlace';
import { readJsonSafely, writeJsonSafely } from '../../media/safeJson';
import type { useAudioQueue } from '../useAudioQueue';

/**
 * Where each video watched stopped (src/reader/videoPlace.ts has the rules), kept in a file in the
 * documents folder on this phone only. Watch starts a video from its place, and the mini player
 * (VideoMiniPlayer) shows the latest as a way back to it. `pill` is whether the mini player shows it
 * (its X hides it until another video is watched); `foreground` is whether it shows instead of Up
 * Next's pill: it does from the moment a video is watched, until Up Next plays something again.
 */
const FILE = 'video-places.json';

/** How often, at most, the place is written while a video plays; leaving Watch writes the latest. */
const KEEP_EVERY_MS = 5000;

type State = { places: VideoPlace[]; pill: boolean; foreground: boolean };

let state: State = { places: [], pill: true, foreground: true };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: State) {
  const write = next.places !== state.places || next.pill !== state.pill;
  state = next;
  if (write) {
    try {
      writeJsonSafely(Paths.document, FILE, { places: next.places, pill: next.pill });
    } catch {
      // Still known until the app closes; only the places are lost then.
    }
  }
  for (const l of listeners) l();
}

/** The places as the file holds them, read once. */
export function loadVideoPlaces(): Promise<void> {
  loading ??= (async () => {
    try {
      const read = parseVideoFile(await readJsonSafely(Paths.document, FILE));
      // A place kept before the file was read is newer than the file's.
      state = { ...state, places: [...state.places, ...read.places.filter((r) => !state.places.some((p) => p.id === r.id))], pill: state.places.length ? state.pill : read.pill };
      for (const l of listeners) l();
    } catch {
      // An unreadable file holds no places.
    }
  })();
  return loading;
}

function keepVideo(video: WatchedVideo, at: number, duration: number | null) {
  const places = keepVideoPlace(state.places, video, at, duration);
  // Watching it brings the mini player back, over Up Next's; a video just started and not kept doesn't.
  const kept = places[0]?.id === video.id;
  set({ places, pill: kept ? true : state.pill, foreground: kept ? true : state.foreground });
}

/** The mini player's X: it hides until another video is watched. The place stays, so the video still starts where it stopped. */
export function hideVideoPill() {
  set({ ...state, pill: false });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Every video with a place, the last watched first. */
export function useVideoPlaces(): readonly VideoPlace[] {
  useEffect(() => { void loadVideoPlaces(); }, []);
  return useSyncExternalStore(subscribe, () => state.places);
}

/** How far into the video `id` the learner stopped, 0 to 1, or null (videoShare). */
export function useVideoShare(id: string): number | null {
  const places = useVideoPlaces();
  return videoShare(videoPlaceOf(places, id));
}

/**
 * The video the mini player takes the learner back to, or null while Up Next's pill shows instead
 * (it plays again), it was closed, or there is none. Called once, by the tab layout.
 */
export function useVideoPill(audio: Pick<ReturnType<typeof useAudioQueue>, 'playing'>): VideoPlace | null {
  const { places, pill, foreground } = useSyncExternalStore(subscribe, () => state);
  useEffect(() => { void loadVideoPlaces(); }, []);
  useEffect(() => {
    if (audio.playing && state.foreground) set({ ...state, foreground: false });
  }, [audio.playing]);
  return pill && foreground ? places[0] ?? null : null;
}

/**
 * Where Watch starts the video `id`: `at` when it was opened at a second (the mini player's way back,
 * a video whose lines came ready while it played), else where it stopped. Not ready until the places
 * are read, so the player isn't started at the beginning and then moved; read once, as Watch opens.
 */
export function useVideoStart(id: string | undefined, at: number | undefined): { ready: boolean; start: number | undefined } {
  const [found, setFound] = useState<{ id: string; start: number } | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    void loadVideoPlaces().then(() => {
      if (live) setFound({ id, start: at ?? videoStartAt(videoPlaceOf(state.places, id)) });
    });
    return () => { live = false; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps -- `at` is read once, as Watch opens
  return found && found.id === id ? { ready: true, start: found.start } : { ready: false, start: undefined };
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
    if (!isVideoTime(latest.current !== null, ms)) return;
    latest.current = { seconds: ms / 1000, duration: durationMs ? durationMs / 1000 : latest.current?.duration ?? null };
    const now = Date.now();
    if (now - keptAt.current < KEEP_EVERY_MS) return;
    keptAt.current = now;
    keep();
  }, [keep]);
}
