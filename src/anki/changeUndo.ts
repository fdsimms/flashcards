import { cardHomeDeck, isInDeck } from '../core/deckTree';
import type { CardState } from '../core/cardState';
import type { Card, Note } from '../core/types';
import type { AnkiLink } from '../db/ankiLink';
import { changedOnly as changedFrankiRows, DECK_TABLES, NOTE_TABLES, sameSnapshot, type RowScope, type RowSnapshot } from '../db/rowSnapshot';
import { deleteDeck } from './deckService';
import { deleteNotes, saveNote, setCardStates, type NoteDraft, type NoteStore } from './noteService';
import { captureRows, changedOnly as changedAnkiRows, deckRowKeys, keysIn, keysOf, noteRowKeys, sameRows, swapAnkiRows, writtenLocally, type AnkiRowKeys, type AnkiRows } from './rowUndo';
import { nativeDeckName } from './sync/deckRows';
import type { SyncDb } from './sync/collectionSync';

/**
 * Undo and Redo outside Review (#445): saving a note, deleting notes or a deck, and Suspend all or
 * Unsuspend all. Each is recorded as the rows it touched, before and after, in the kept collection
 * (src/anki/rowUndo.ts) and in Franki's own tables (src/db/rowSnapshot.ts), so Undo puts back exactly
 * what was there (a deleted note's review history included) and Redo exactly what the change left.
 *
 * Either runs only while every one of those rows is still as the other left them: a sync gives the
 * collection's rows the server's usn, and a later answer changes a card, so a change that's been
 * synced, or touched since, is refused and nothing moves (`undoChange` returns false).
 */

export interface RecordedChange {
  /** What was done, for the header's menu ("Delete deck"). */
  label: string;
  /** What it did, for the strip ("Deleted Polski and its 420 cards."). */
  summary: string;
  franki: { scope: RowScope; before: RowSnapshot; after: RowSnapshot };
  anki?: { before: AnkiRows; after: AnkiRows };
  /** When it was done. */
  at: number;
}

export interface Recording<T> {
  label: string;
  /**
   * Franki's rows it can touch. A function of the result for a change that makes notes (an add):
   * their ids are new, so before it there were none of their rows.
   */
  franki: RowScope | ((result: T) => RowScope);
  /** The collection's rows it can touch; called before (no result) and after, and the keys of both are kept. */
  ankiKeys?: (db: SyncDb, result?: T) => Promise<AnkiRowKeys | null>;
  /**
   * Keep only the rows the change did alter (`changedOnly`), for one read broadly: every card a
   * filtered deck's search could gather, every deck a preset could reach. A row left as it was needs
   * nothing put back, and a later answer to it mustn't stand in the way of Undo.
   */
  onlyChanged?: boolean;
}

const inAnki = <T,>(store: NoteStore, fn: (db: SyncDb) => Promise<T>) => store.lockAnki(() => store.withSyncConnection(fn));
const emptyRows = (scope: RowScope): RowSnapshot => Object.fromEntries(scope.tables.map((t) => [t, []]));

/**
 * Runs `write`, reading the rows it can touch before and after. No change is returned when nothing
 * changed, or when a sync ran in between and sent some of it (an undo then would disagree with the server).
 */
export async function recorded<T>(store: NoteStore, r: Recording<T>, write: () => Promise<T>, summary: (result: T) => string, now: Date): Promise<{ result: T; change?: RecordedChange }> {
  const kept = !!r.ankiKeys && !!(await store.keptCollection());
  const fixedScope = typeof r.franki === 'function' ? undefined : r.franki;
  const before = fixedScope ? await store.snapshotRows(fixedScope) : undefined;
  let keys: AnkiRowKeys = {};
  let ankiBefore: AnkiRows | undefined;
  if (kept) {
    await inAnki(store, async (db) => {
      keys = (await r.ankiKeys!(db)) ?? {};
      ankiBefore = await captureRows(db, keys);
    });
  }
  const result = await write();
  const scope = fixedScope ?? (r.franki as (result: T) => RowScope)(result);
  const after = await store.snapshotRows(scope);
  let ankiAfter: AnkiRows | undefined;
  if (kept && ankiBefore) {
    await inAnki(store, async (db) => {
      // What the change made that couldn't be named before it (a card an edit added): absent before.
      const all = keysOf(keys, (await r.ankiKeys!(db, result)) ?? {});
      ankiAfter = await captureRows(db, all);
      const id = (t: string, key: unknown[]) => `${t}:${JSON.stringify(key.map(String))}`;
      const known = new Set(Object.entries(ankiBefore!).flatMap(([t, list]) => (list ?? []).map((e) => id(t, e.key))));
      for (const [t, list] of Object.entries(ankiAfter) as [keyof AnkiRows, NonNullable<AnkiRows[keyof AnkiRows]>][]) {
        const extra = list.filter((e) => !known.has(id(t, e.key))).map((e) => ({ key: e.key, row: null }));
        if (extra.length) ankiBefore![t] = [...(ankiBefore![t] ?? []), ...extra];
      }
    });
  }
  let franki = { scope, before: before ?? emptyRows(scope), after };
  let anki = ankiBefore && ankiAfter ? { before: ankiBefore, after: ankiAfter } : undefined;
  if (r.onlyChanged) {
    franki = changedFrankiRows(franki.scope, franki.before, franki.after);
    if (anki) anki = changedAnkiRows(anki.before, anki.after);
  }
  const changed = !sameSnapshot(franki.before, franki.after) || (anki && !sameRows(anki.before, anki.after));
  if (!changed || (anki && !writtenLocally(anki.before, anki.after))) return { result };
  return { result, change: { label: r.label, summary: summary(result), franki, anki, at: now.getTime() } };
}

/**
 * The change with its "after" read again, for work Franki does on its own straight after it (a new
 * note's recording, saved into it in the background), so Undo takes that back with it. Undefined when
 * a sync has sent some of it since.
 */
export async function recaptureAfter(store: NoteStore, change: RecordedChange): Promise<RecordedChange | undefined> {
  const after = await store.snapshotRows(change.franki.scope);
  let anki = change.anki;
  if (anki && (await store.keptCollection())) {
    const was = anki;
    const now = await inAnki(store, (db) => captureRows(db, keysIn(was.after)));
    if (!writtenLocally(was.before, now)) return undefined;
    anki = { before: was.before, after: now };
  }
  return { ...change, franki: { ...change.franki, after }, anki };
}

/** Puts one side of a change in place of the other, if the other is still exactly what's there. */
async function swap(store: NoteStore, change: RecordedChange, to: 'before' | 'after', now: Date): Promise<boolean> {
  const from = to === 'before' ? 'after' : 'before';
  if (!sameSnapshot(await store.snapshotRows(change.franki.scope), change.franki[from])) return false;
  if (change.anki) {
    if (!(await store.keptCollection())) return false;
    const done = await inAnki(store, (db) => swapAnkiRows(db, change.anki![from], change.anki![to], now));
    if (!done) return false;
  }
  await store.restoreRows(change.franki.scope, change.franki[to]);
  return true;
}

/** Takes the change back. False, with nothing changed, once it's been synced or touched since. */
export const undoChange = (store: NoteStore, change: RecordedChange, now: Date = new Date()) => swap(store, change, 'before', now);
/** Does the change again after an undo. False, with nothing changed, once anything it touched changed since. */
export const redoChange = (store: NoteStore, change: RecordedChange, now: Date = new Date()) => swap(store, change, 'after', now);

/** The Anki note id of a Franki note, through its cards' Anki ids. */
async function ankiNoteOf(db: SyncDb, cards: Card[]): Promise<number | null> {
  for (const c of cards) {
    if (!c.ankiId) continue;
    const row = await db.first<{ nid: number }>('SELECT nid FROM cards WHERE id = ?', Number(c.ankiId));
    if (row) return Number(row.nid);
  }
  return null;
}

/** Saves a note (`saveNote`), an edit or a new one, recorded for Undo. */
export async function saveNoteRecorded(store: NoteStore, draft: NoteDraft, now: Date = new Date()) {
  if (!draft.id) return addNotesRecorded(store, draft.tags, async () => [await saveNote(store, draft, now)], (added) => added[0], now);
  const id = draft.id;
  const old = await store.getNote(id);
  const cards = (await store.listCards()).filter((c) => c.noteId === id);
  let nid: number | null | undefined;
  return recorded(store, {
    label: 'Edit note',
    franki: { noteIds: [id], tables: ['notes', 'cards'] },
    ankiKeys: async (db) => {
      if (nid === undefined) nid = await ankiNoteOf(db, cards);
      return nid === null ? null : noteRowKeys(db, [nid], [...(old?.tags ?? []), ...draft.tags]);
    },
  }, () => saveNote(store, { ...draft, id }, now), () => 'Saved the note.', now);
}

/**
 * Adds notes (`write`, which saves them and returns those it added, any it refused left out), recorded
 * for Undo as one change: Undo takes them away again, as Anki's undo of Add Note does (no grave, as
 * they were never synced). `pick` turns the notes added into the result the caller wants back. `tags` is
 * every tag the notes will have, known before (a tag already in the collection's list stays in it).
 */
export async function addNotesRecorded<T>(store: NoteStore, tags: string[], write: () => Promise<Note[]>, pick: (added: Note[]) => T, now: Date = new Date()) {
  const r = await recorded<Note[]>(store, {
    label: 'Add note',
    franki: (added) => ({ noteIds: added.map((n) => n.id), tables: ['notes', 'cards'] }),
    ankiKeys: async (db, added) => {
      const nids = (added ?? []).map((n) => Number(n.id)).filter((n) => Number.isFinite(n));
      // Before: the new-card position the adds take, and the tag list they may add to.
      return noteRowKeys(db, nids, tags);
    },
  }, write, (added) => (added.length === 1 ? 'Added the note.' : `Added ${added.length.toLocaleString('en-US')} notes.`), now);
  const change = r.change && r.result.length > 1 ? { ...r.change, label: 'Add notes' } : r.change;
  return { result: pick(r.result), change };
}

/**
 * Deletes notes (`deleteNotes`), recorded for Undo with their cards and review history. `also` runs
 * straight after as part of the same change, with the config values it writes named in `config`
 * (Delete skill cards turns automatic adding off).
 */
export async function deleteNotesRecorded(store: NoteStore, noteIds: string[], now: Date = new Date(), o: {
  label?: string; summary?: (deleted: number) => string; also?: () => Promise<unknown>; config?: string[];
} = {}) {
  const ids = [...new Set(noteIds)];
  const all = await store.listCards();
  const cardsOf = new Map(ids.map((id) => [id, all.filter((c) => c.noteId === id)]));
  let nids: number[] | undefined;
  return recorded(store, {
    label: o.label ?? (ids.length === 1 ? 'Delete note' : 'Delete notes'),
    franki: { noteIds: ids, tables: NOTE_TABLES },
    ankiKeys: async (db) => {
      if (!nids) {
        nids = [];
        for (const id of ids) {
          const nid = await ankiNoteOf(db, cardsOf.get(id) ?? []);
          if (nid !== null) nids.push(nid);
        }
      }
      const keys = await noteRowKeys(db, nids);
      return { ...keys, config: [...(keys.config ?? []), ...(o.config ?? []).map((k) => [k])] };
    },
  }, async () => {
    const r = await deleteNotes(store, ids, now);
    if (o.also) await o.also();
    return r;
  }, (r) => o.summary?.(r.deleted.length) ?? (r.deleted.length === 1 ? 'Deleted the note.' : `Deleted ${r.deleted.length.toLocaleString('en-US')} notes.`), now);
}

/**
 * Deletes `deck` and its subdecks (`deleteDeck`), recorded for Undo with every note, card and setting
 * they took. `cards` is how many cards it deletes, as the question before it said (`deckDeletionPreview`).
 */
export async function deleteDeckRecorded(store: NoteStore, deck: string, cards: number, refresh: () => Promise<void>, now: Date = new Date()) {
  const [notes, all, params, settings] = await Promise.all([store.listNotes(), store.listCards(), store.listDeckParams(), store.listDeckSettings()]);
  const deckOf = new Map(notes.map((n) => [n.id, n.deck]));
  // Every note with a card going, a card coming home from a filtered deck of it, or no cards at all in it.
  const touched = all.filter((c) => isInDeck(cardHomeDeck(c, deckOf.get(c.noteId) ?? 'Imported'), deck) || (c.filteredDeck !== undefined && isInDeck(c.filteredDeck, deck)));
  const noteIds = [...new Set([...touched.map((c) => c.noteId), ...notes.filter((n) => isInDeck(n.deck, deck)).map((n) => n.id)])];
  const decks = [...new Set([...notes.map((n) => n.deck), ...params.keys(), ...settings.keys()])].filter((d) => isInDeck(d, deck));
  let keys: AnkiRowKeys | null | undefined;
  return recorded(store, {
    label: 'Delete deck',
    franki: { noteIds, decks, tables: [...NOTE_TABLES, ...DECK_TABLES] },
    // The deck is gone after, so the keys found before stand for both.
    ankiKeys: async (db) => (keys === undefined ? (keys = await deckRowKeys(db, nativeDeckName(deck))) : keys),
  }, () => deleteDeck(store, deck, refresh, now), () => (cards
    ? `Deleted "${deck}" and its ${cards.toLocaleString('en-US')} ${cards === 1 ? 'card' : 'cards'}.`
    : `Deleted ${deck}.`), now);
}

/** Suspend all or Unsuspend all (`setCardStates` on `targets`), recorded for Undo. */
export async function setCardStatesRecorded(
  store: NoteStore & Pick<AnkiLink, 'setAnkiCardStates'>, targets: Card[], change: (s: CardState) => CardState,
  o: { now: Date; dayStartsAtHour: number; label: string; summary: string },
) {
  return recorded(store, {
    label: o.label,
    franki: { noteIds: [...new Set(targets.map((c) => c.noteId))], tables: ['cards'] },
    ankiKeys: async () => {
      const ids = targets.filter((c) => c.ankiId).map((c) => [Number(c.ankiId)]);
      return ids.length ? { cards: ids } : null;
    },
  }, () => setCardStates(store, targets, change, o.now, o.dayStartsAtHour), () => o.summary, o.now);
}
