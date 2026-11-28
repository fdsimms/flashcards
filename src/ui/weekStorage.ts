import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { parseWeekFocus, type WeekFocus } from '../core/week';

/**
 * The weekly review's own state on this phone (src/core/week.ts), in the Keychain like Today's plan's
 * (src/tools/planStorage.ts): each language's focus for the week it was chosen in, and the last week whose
 * review was opened, so Today's card shows until then. A failed save only means the card shows again,
 * or the focus is forgotten after a relaunch.
 */

const FOCUS_KEY = 'week.focus';
const SEEN_KEY = 'week.seen';

let focuses: Record<string, WeekFocus> = {};
let seen: string | null = null;
let loaded: Promise<void> | undefined;
const listeners = new Set<() => void>();
const notify = () => { for (const l of listeners) l(); };

function load(): Promise<void> {
  loaded ??= Promise.all([SecureStore.getItemAsync(FOCUS_KEY).catch(() => null), SecureStore.getItemAsync(SEEN_KEY).catch(() => null)])
    .then(([f, s]) => { focuses = parseWeekFocus(f); seen = s; });
  return loaded;
}

/** Sets (or with null clears) a language's focus. */
export async function saveWeekFocus(language: string, focus: WeekFocus | null): Promise<void> {
  await load();
  const next = { ...focuses };
  if (focus) next[language] = focus;
  else delete next[language];
  focuses = next;
  notify();
  await SecureStore.setItemAsync(FOCUS_KEY, JSON.stringify(next)).catch(() => undefined);
}

/** The review of the week starting `week` (its key) was opened. */
export async function markWeekSeen(week: string): Promise<void> {
  await load();
  if (seen === week) return;
  seen = week;
  notify();
  await SecureStore.setItemAsync(SEEN_KEY, week).catch(() => undefined);
}

/** The kept focuses and the last week seen, once read; undefined until then. */
export function useWeekState(): { focuses: Record<string, WeekFocus>; seen: string | null } | undefined {
  const [state, setState] = useState<{ focuses: Record<string, WeekFocus>; seen: string | null }>();
  useEffect(() => {
    let live = true;
    const read = () => { void load().then(() => { if (live) setState({ focuses, seen }); }); };
    read();
    listeners.add(read);
    return () => { live = false; listeners.delete(read); };
  }, []);
  return state;
}
