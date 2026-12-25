import { useSyncExternalStore } from 'react';
import { useLasting } from './useLasting';

/**
 * The deck something is being done to (DeckActions.tsx: exported, suspended, rebuilt), so its row on Today and Decks
 * shows it's under way. One at a time, as the actions are.
 */
let deck: string | null = null;
let latest: object | null = null;
const listeners = new Set<() => void>();
const set = (next: string | null) => { deck = next; for (const l of listeners) l(); };

/** Marks `on` as being worked on. Returns what to call when it's done, which leaves a deck marked since alone. */
export function markDeckWorking(on: string): () => void {
  const mine = {};
  latest = mine;
  set(on);
  return () => { if (latest === mine) set(null); };
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Whether `name` is the deck being worked on, once that has taken long enough to show. */
export function useDeckWorking(name: string): boolean {
  return useLasting(useSyncExternalStore(subscribe, () => deck === name));
}
