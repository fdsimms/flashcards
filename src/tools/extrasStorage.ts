import * as SecureStore from 'expo-secure-store';
import type { Language } from '../reader/api';
import { EMPTY_EXTRA_STATE, parseExtraState, recordAnswer, recordRead, type ExtraState } from './extras';
import type { ToolId } from './tools';

/**
 * What's been done today outside the cards (extras.ts: a drill's answers, a text read), kept on this
 * phone in the Keychain: read once, then held here, and every change reaches the screens listening
 * (`subscribeExtras`). A failed save only means an item of Today's plan shows as not done again after
 * a relaunch. (Daily extras' settings were kept beside it, under `extras.prefs`, until Today's plan
 * took its place; that key is no longer read.)
 */

const STATE_KEY = 'extras.state';

let state: ExtraState = EMPTY_EXTRA_STATE;
let loaded: Promise<void> | undefined;
const listeners = new Set<() => void>();

/** What's saved, as it is now. The read happens once. */
export function loadExtras(): Promise<ExtraState> {
  loaded ??= SecureStore.getItemAsync(STATE_KEY).catch(() => null).then((s) => { state = parseExtraState(s); });
  return loaded.then(() => state);
}

/** Calls `listener` after every change; returns the way to stop. */
export function subscribeExtras(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const notify = () => { for (const l of listeners) l(); };

// One change at a time, so two answers saved together don't overwrite each other.
let queue: Promise<void> = Promise.resolve();

/** Changes what's been done: `change` gets the state as it is when its turn comes. */
export function updateExtraState(change: (s: ExtraState) => ExtraState): Promise<void> {
  queue = queue.then(async () => {
    await loadExtras();
    state = change(state);
    notify();
    await SecureStore.setItemAsync(STATE_KEY, JSON.stringify(state));
  }).catch(() => undefined);
  return queue;
}

/** A Practice drill's answer, recorded as it's marked (src/ui/tools/useMarks.ts). */
export function recordExtraAnswer(tool: ToolId, language: Language): void {
  updateExtraState((s) => recordAnswer(s, tool, language, Date.now()));
}

/** A text in `language` read to its end (src/ui/Reader.tsx). */
export function recordExtraRead(language: Language): void {
  updateExtraState((s) => recordRead(s, language, Date.now()));
}
