import React, { createContext, useContext, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import type { VideoPlace } from '../../reader/videoPlace';
import { space } from '../theme';

/** What the tabs' player (TabPlayer) shows: Up Next's item, the last video watched, or nothing. The tab layout decides. */
export type TabPlaying = 'audio' | VideoPlace | null;

export const TabPlayingContext = createContext<TabPlaying>(null);

// The player's height as last laid out. Every tab draws the same card, so one number does for all of them.
let height = 0;
const listeners = new Set<() => void>();

export function keepPlayerHeight(next: number) {
  if (next === height) return;
  height = next;
  for (const l of listeners) l();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** The room the player takes over the bottom of a tab's screen, 0 while there's none. */
export function usePlayerRoom(): number {
  const playing = useContext(TabPlayingContext);
  const measured = useSyncExternalStore(subscribe, () => height);
  return playing === null ? 0 : measured + space.s * 2;
}

/** The end of a tab screen's list, so its last row scrolls clear of the player. */
export function PlayerRoom() {
  const room = usePlayerRoom();
  return room ? <View style={{ height: room }} /> : null;
}
