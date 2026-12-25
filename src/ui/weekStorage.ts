import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { parseWeekFocus, withFocus, type WeekFocus } from '../core/week';
import type { AnkiLink } from '../db/ankiLink';
import { useApp } from './AppContext';

/**
 * The weekly review's state (src/core/week.ts). Each language's focus is kept in the Anki collection
 * (src/anki/weekFocus.ts), so a sync carries it to every device and the MCP can read and set it; it's
 * read again after each sync. Without a collection it's kept on this phone, in the Keychain. The last
 * week whose review was opened is this phone's own (Keychain), so Today's card shows here until then.
 */

const FOCUS_KEY = 'week.focus';
const SEEN_KEY = 'week.seen';

let focuses: Record<string, WeekFocus> = {};
let seen: string | null = null;
let seenLoaded: Promise<void> | undefined;
const listeners = new Set<() => void>();
const notify = () => { for (const l of listeners) l(); };

const loadSeen = () => {
  seenLoaded ??= SecureStore.getItemAsync(SEEN_KEY).catch(() => null).then((s) => { seen = s; });
  return seenLoaded;
};

/** The focuses as the collection has them, else as the Keychain does. */
async function readFocuses(repo: Pick<AnkiLink, 'ankiWeekFocuses'>): Promise<Record<string, WeekFocus>> {
  const kept = await repo.ankiWeekFocuses().catch(() => null);
  if (kept) return kept;
  return parseWeekFocus(await SecureStore.getItemAsync(FOCUS_KEY).catch(() => null));
}

/** Sets a language's focus for its week, or with null clears this week's (`withFocus`): in the collection, or with none in the Keychain. `thisWeek` is this week's key. */
export async function saveWeekFocus(repo: Pick<AnkiLink, 'setAnkiWeekFocus'>, language: string, focus: WeekFocus | null, thisWeek: string): Promise<void> {
  const next = { ...focuses };
  const kept = withFocus(focuses[language], focus, thisWeek);
  if (kept) next[language] = kept;
  else delete next[language];
  focuses = next;
  notify();
  const inCollection = await repo.setAnkiWeekFocus(language, focus, thisWeek).catch(() => false);
  if (!inCollection) await SecureStore.setItemAsync(FOCUS_KEY, JSON.stringify(next)).catch(() => undefined);
}

/** The review of the week starting `week` (its key) was opened. */
export async function markWeekSeen(week: string): Promise<void> {
  await loadSeen();
  if (seen === week) return;
  seen = week;
  notify();
  await SecureStore.setItemAsync(SEEN_KEY, week).catch(() => undefined);
}

/** The focuses and the last week seen, once read (and again after each sync); undefined until then. */
export function useWeekState(): { focuses: Record<string, WeekFocus>; seen: string | null } | undefined {
  const { repo, syncing } = useApp();
  const [state, setState] = useState<{ focuses: Record<string, WeekFocus>; seen: string | null }>();
  useEffect(() => {
    if (syncing) return;
    let live = true;
    void Promise.all([readFocuses(repo), loadSeen()]).then(([read]) => {
      focuses = read;
      if (live) setState({ focuses, seen });
    });
    return () => { live = false; };
  }, [repo, syncing]);
  useEffect(() => {
    const changed = () => setState({ focuses, seen });
    listeners.add(changed);
    return () => { listeners.delete(changed); };
  }, []);
  return state;
}
