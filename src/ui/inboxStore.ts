import { Paths } from 'expo-file-system';
import { useEffect, useSyncExternalStore } from 'react';
import { counts } from '../reader/noteQueue';
import { noteQueueStore } from '../reader/noteQueueStore';
import type { FsrsProposal } from '../core/fsrsFit';
import { inboxItems, markSkillsSeen, parseSeen, skillLanguageDeck, type InboxItem, type SeenSkills } from '../core/inbox';
import type { Note } from '../core/types';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import { useApp } from './AppContext';
import { useFsrsAuto } from './useFsrsAuto';

/**
 * "Needs a look" (src/core/inbox.ts has the rules), one copy for every screen: the Decks toolbar's
 * button, the Decks tab's badge and the list itself. `useInboxDriver` (mounted once, in the tab layout)
 * reads the sources after each sync (and the note queue as it changes) and feeds them in; everything else only reads. What has been looked
 * at is this phone's own, kept in the documents folder.
 */

const FILE = 'inbox-seen.json';

let ready: readonly FsrsProposal[] = [];
let skillNotes: readonly Note[] = [];
let seen: SeenSkills | null = null;
let items: InboxItem[] = [];
const listeners = new Set<() => void>();

function recompute() {
  const queue = counts(noteQueueStore.get().queue?.items ?? []);
  items = seen ? inboxItems(ready, skillNotes, seen, { ready: queue.ready, failed: queue.failed }) : [];
  listeners.forEach((l) => l());
}

async function loadSeen(): Promise<SeenSkills> {
  if (!seen) {
    const saved = await readJsonSafely(Paths.document, FILE);
    seen = parseSeen(saved, Date.now());
    // The first read sets the baseline, so cards that were already there never count as new.
    if (saved === null) writeJsonSafely(Paths.document, FILE, seen);
  }
  return seen;
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** The rows waiting for a look, in the order the list shows them. */
export const useInboxItems = (): readonly InboxItem[] => useSyncExternalStore(subscribe, () => items);

/** Counts a language deck's new skill cards as looked at, from now. */
export async function markSkillsLookedAt(deck: string): Promise<void> {
  seen = markSkillsSeen(await loadSeen(), deck, Date.now());
  try { writeJsonSafely(Paths.document, FILE, seen); } catch { /* The row comes back next launch: nothing is lost. */ }
  recompute();
}

/** Reads the inbox's sources whenever a sync isn't running. Called once, from the tab layout. */
export function useInboxDriver() {
  const { repo, syncing } = useApp();
  const { ready: proposals } = useFsrsAuto();
  // The note queue's words finishing (or being approved) changes the rows without a sync.
  useEffect(() => noteQueueStore.subscribe(recompute), []);
  useEffect(() => {
    if (syncing) return;
    let live = true;
    void (async () => {
      try {
        const [, notes] = await Promise.all([loadSeen(), repo.listNotes()]);
        if (!live) return;
        skillNotes = notes.filter((n) => skillLanguageDeck(n) !== undefined);
        ready = proposals;
        recompute();
      } catch {
        // No collection to read: nothing to show.
      }
    })();
    return () => { live = false; };
  }, [repo, syncing, proposals]);
}
