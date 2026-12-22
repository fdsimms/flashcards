import { useEffect, useMemo, useState } from 'react';
import { maintainedDecks, NONE_MAINTAINED, type Maintaining } from '../core/maintaining';
import type { AnkiLink } from '../db/ankiLink';
import type { Language } from '../reader/api';

/**
 * Which languages are being maintained (src/core/maintaining.ts has the rules), held for every screen that shows it:
 * the Languages page, Decks, Deck options, Review's queue and Today's plan. The value lives in the collection
 * (AnkiLink's `ankiMaintaining`). AppContext calls `useMaintainingPref` in one line, which reads it once the repo is
 * open and again after each sync, since one may bring a choice made on another device.
 */
type MaintainingRepo = Pick<AnkiLink, 'ankiMaintaining' | 'setAnkiMaintaining'>;

let current: Maintaining | undefined;
const listeners = new Set<(m: Maintaining) => void>();

function publish(next: Maintaining): void {
  // The same choices keep the same map, so a sync that changed nothing here doesn't rebuild Review's queue.
  if (current && current.size === next.size && [...next].every(([l, since]) => current!.get(l) === since)) return;
  current = next;
  for (const l of listeners) l(next);
}

/** Reads the choices from the repo and shows them everywhere; a failed read leaves them as they were. */
export async function loadMaintaining(repo: MaintainingRepo): Promise<Maintaining> {
  const read = await repo.ankiMaintaining().catch(() => current ?? NONE_MAINTAINED);
  publish(read);
  return current ?? read;
}

/** Sets a language to Maintaining since a study day, or with null to Learning; throws when it can't be saved. The caller counts the decks again. */
export async function saveMaintaining(repo: MaintainingRepo, language: Language, since: string | null): Promise<void> {
  publish(await repo.setAnkiMaintaining(language, since));
}

/** The languages being maintained, following each change; undefined until they've been read. */
export function useMaintaining(): Maintaining | undefined {
  const [all, setAll] = useState<Maintaining | undefined>(current);
  useEffect(() => {
    setAll(current);
    listeners.add(setAll);
    return () => { listeners.delete(setAll); };
  }, []);
  return all;
}

/** Whether a deck is in a maintained language (`maintainedDecks`), the same function until the choices change. */
export function useMaintainedDecks(): (deck: string) => boolean {
  const all = useMaintaining();
  return useMemo(() => maintainedDecks(all ?? NONE_MAINTAINED), [all]);
}

/**
 * Reads the choices when the repo opens and after each sync. The deck list reads them itself each time it's counted
 * (useDeckRows), which it is after a sync that brought anything, so nothing here counts it again.
 */
export function useMaintainingPref(repo: MaintainingRepo | null | undefined, syncing: boolean): void {
  useEffect(() => { if (repo && !syncing) void loadMaintaining(repo); }, [repo, syncing]);
}
