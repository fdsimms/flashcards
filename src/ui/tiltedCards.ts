import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

/**
 * Settings, Today, Tilted cards: whether the pile of cards on the table, and the book at the top of Read, lie at a slight
 * angle, on by default. Off, the cards lie straight, one behind the other. The phone's own, in the Keychain like Quiet
 * mode's setting, so it stays out of a backup and never reaches Anki. Read at once rather than with
 * `getItemAsync`, so the cards are never drawn one way and then turned.
 */
const KEY = 'cards.tilted';

let current: boolean | undefined;
const listeners = new Set<() => void>();

function tilted(): boolean {
  if (current === undefined) {
    try { current = SecureStore.getItem(KEY) !== 'off'; }
    catch { current = true; }
  }
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** A Keychain that won't take it only loses it at the next launch. */
export function setTiltedCards(on: boolean): void {
  current = on;
  for (const l of listeners) l();
  SecureStore.setItemAsync(KEY, on ? 'on' : 'off').catch(() => undefined);
}

export const useTiltedCards = (): boolean => useSyncExternalStore(subscribe, tilted);
