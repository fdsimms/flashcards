import { useSyncExternalStore } from 'react';
import type { GlossLanguage } from '../../reader/api';
import type { QueueItem, WatchList } from '../../reader/watchPlaylist';

/**
 * The playlist or channel list a video was opened from, and which video Watch is playing from it, held in
 * memory while Watch is open (docs/read-and-listen/architecture.md, "Playlists, channels and shows as pages"). The playlist page sets it
 * when a video is played (with Shuffle's order, if any), so Watch's playlist bar and list need no request
 * to YouTube; a Watch restored without it has no bar. Nothing here is kept on the phone.
 */
type State = { list: WatchList | null; now: { videoId: string; language: GlossLanguage } | null };

let state: State = { list: null, now: null };
const listeners = new Set<() => void>();
const picks = new Set<(item: QueueItem) => void>();

function set(next: State) {
  state = next;
  for (const l of listeners) l();
}

/** The list Watch is about to open a video from. */
export const setWatchList = (list: WatchList) => set({ list, now: state.list?.id === list.id ? state.now : null });

/** The video Watch is playing from the list. */
export const setWatchNow = (now: State['now']) => set({ ...state, now });

/** A row of the list sheet was tapped: Watch, behind the sheet, switches to that video. */
export const pickWatchVideo = (item: QueueItem) => { for (const p of picks) p(item); };

/** Watch hears a row tapped in the list sheet. */
export function onWatchPick(listener: (item: QueueItem) => void): () => void {
  picks.add(listener);
  return () => { picks.delete(listener); };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const useWatchListState = (): State => useSyncExternalStore(subscribe, () => state);
