import { Paths } from 'expo-file-system';
import { useEffect, useSyncExternalStore } from 'react';
import { counts } from '../reader/noteQueue';
import { noteQueueStore } from '../reader/noteQueueStore';
import type { FsrsProposal } from '../core/fsrsFit';
import { inboxItems, markSkillsSeen, markTextsSeen, parseSeen, skillLanguageDeck, type InboxItem, type PreparedText, type SeenSkills } from '../core/inbox';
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
let prepared: readonly PreparedText[] = [];
let seen: SeenSkills | null = null;
let items: InboxItem[] = [];
const listeners = new Set<() => void>();

function recompute() {
  const queue = counts(noteQueueStore.get().queue?.items ?? []);
  items = seen ? inboxItems(ready, skillNotes, seen, prepared, { ready: queue.ready, failed: queue.failed }) : [];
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

/** Counts the prepared episodes and videos with these text ids as looked at. */
export async function markPreparedLookedAt(ids: readonly number[]): Promise<void> {
  seen = markTextsSeen(await loadSeen(), ids);
  try { writeJsonSafely(Paths.document, FILE, seen); } catch { /* The row comes back next launch: nothing is lost. */ }
  recompute();
}

/** Reads the inbox's sources whenever a sync isn't running. Called once, from the tab layout. */
export function useInboxDriver() {
  const { repo, syncing, reader } = useApp();
  const api = reader.api;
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
        // What the server prepared by itself; a server that can't be reached leaves the rows as they were.
        if (api) {
          const found = await api.autoPrepared().catch(() => null);
          if (live && found) { prepared = found.texts; recompute(); }
        } else if (prepared.length) {
          prepared = [];
          recompute();
        }
      } catch {
        // No collection to read: nothing to show.
      }
    })();
    return () => { live = false; };
  }, [repo, syncing, proposals, api]);
}
