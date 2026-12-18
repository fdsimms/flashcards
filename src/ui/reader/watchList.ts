import { useSyncExternalStore } from 'react';
import type { GlossLanguage } from '../../reader/api';
import type { WatchList } from '../../reader/watchPlaylist';

/**
 * The playlist or channel list a video was opened from, and which video Watch is playing from it, held in
 * memory while Watch is open (docs/read-and-listen/architecture.md, "Playlists"). The list screen sets it
 * when a prepared video is opened, so Watch's playlist bar and list need no request to YouTube; a Watch
 * restored without it has no bar. Nothing here is kept on the phone.
 */
type State = { list: WatchList | null; now: { videoId: string; language: GlossLanguage } | null };

let state: State = { list: null, now: null };
const listeners = new Set<() => void>();
const picks = new Set<(textId: number) => void>();

function set(next: State) {
  state = next;
  for (const l of listeners) l();
}

/** The list Watch is about to open a video from. */
export const setWatchList = (list: WatchList) => set({ list, now: state.list?.id === list.id ? state.now : null });

/** The video Watch is playing from the list, once its text is read. */
export const setWatchNow = (now: State['now']) => set({ ...state, now });

/** A row of the list sheet was tapped: Watch, behind the sheet, switches to that text. */
export const pickWatchText = (textId: number) => { for (const p of picks) p(textId); };

/** Watch hears a row tapped in the list sheet. */
export function onWatchPick(listener: (textId: number) => void): () => void {
  picks.add(listener);
  return () => { picks.delete(listener); };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const useWatchListState = (): State => useSyncExternalStore(subscribe, () => state);
