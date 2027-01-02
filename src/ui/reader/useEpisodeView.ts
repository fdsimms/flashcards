import { Paths } from 'expo-file-system';
import { useEffect, useSyncExternalStore } from 'react';
import { EMPTY_LIST_STATE, parseListState, withArchived, withVideoView, withView, type EpisodeListState, type EpisodeView, type VideoView } from '../../reader/episodeView';
import { readJsonSafely, writeJsonSafely } from '../../media/safeJson';

/**
 * Each show's, playlist's and channel's sort and filter, and the episodes or videos archived out of its list (src/reader/episodeView.ts
 * has the rules), kept in a file in the documents folder on this phone only. One store for the whole
 * app, so a show's list opened from Listen or from the add screen shows the same thing.
 */
const FILE = 'episode-list-view.json';

let state: EpisodeListState = EMPTY_LIST_STATE;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: EpisodeListState) {
  if (next === state) return;
  state = next;
  try {
    writeJsonSafely(Paths.document, FILE, next);
  } catch {
    // Still known until the app closes; only the choices are lost then.
  }
  for (const l of listeners) l();
}

function load(): Promise<void> {
  loading ??= (async () => {
    try {
      const read = parseListState(await readJsonSafely(Paths.document, FILE));
      // A change made before the file was read is newer than the file's.
      state = { views: { ...read.views, ...state.views }, videoViews: { ...read.videoViews, ...state.videoViews }, archived: { ...read.archived, ...state.archived } };
      for (const l of listeners) l();
    } catch {
      // An unreadable file keeps nothing.
    }
  })();
  return loading;
}

/** The same, once the file has been read, for what isn't drawn. */
export const loadEpisodeListState = (): Promise<EpisodeListState> => load().then(() => state);

export const setEpisodeView = (feed: string, view: EpisodeView) => set(withView(state, feed, view));
export const setVideoView = (id: string, view: VideoView) => set(withVideoView(state, id, view));
export const setEpisodesArchived = (feed: string, guids: readonly string[], on: boolean) => set(withArchived(state, feed, guids, on));

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Every show's view and archive, kept up to date as they change. */
export function useEpisodeListState(): EpisodeListState {
  useEffect(() => { void load(); }, []);
  return useSyncExternalStore(subscribe, () => state);
}
