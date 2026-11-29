import { templateOrdinals } from '../core/template';
import type { Card, Note, NoteType } from '../core/types';
import { recorded } from './changeUndo';
import { NO_COLLECTION, NoteRefused, ordOf, type NoteStore } from './noteService';
import { deleteAnkiCards } from './noteWrites';
import { GRAVE_TYPE, type AnkiRowKeys } from './rowUndo';

/**
 * Anki's Empty Cards (rslib notetype/emptycards.rs, aqt/emptycards.py): a card is empty when its template
 * would show nothing for its note now (its ordinal isn't among the ones the note generates,
 * `templateOrdinals`, Anki's `new_cards_required`), e.g. a reverse card whose Back was cleared or a cloze
 * taken out. Deleting them works as Anki's does with "Keep notes with no valid cards" on (Franki always
 * keeps them): a note whose every card is empty keeps its first, so the note isn't lost. The cards go with
 * graves for sync and their review history stays, as in Anki. Held to tests/fixtures/anki/empty-cards-vectors.json.
 */

export interface NoteWithEmptyCards {
  note: Note;
  /** The empty cards Delete takes, by template order. */
  empty: Card[];
  /** Each of `empty`'s card type, as Anki's report names it: the template's name, or "Cloze 2". */
  names: string[];
  /** Every card of the note is empty: the first is kept, and the note needs editing to show anything. */
  allEmpty: boolean;
}

const cardName = (type: NoteType, ord: number) => (type.kind === 'cloze' ? `Cloze ${ord + 1}` : type.templates.find((t) => t.ord === ord)?.name ?? `Card ${ord + 1}`);

/** The notes with empty cards (in note order, as Anki lists them), from Franki's copy of the collection's notes and cards. A note whose type Franki doesn't have is left out. */
export function findEmptyCards(notes: Note[], cards: Card[], noteTypes: Map<string, NoteType>): NoteWithEmptyCards[] {
  const byNote = new Map<string, Card[]>();
  for (const c of cards) {
    if (c.retired || !c.ankiId) continue;
    byNote.set(c.noteId, [...(byNote.get(c.noteId) ?? []), c]);
  }
  const out: NoteWithEmptyCards[] = [];
  for (const note of notes) {
    const existing = byNote.get(note.id);
    const type = noteTypes.get(note.model);
    if (!existing?.length || !type) continue;
    const generated = new Set(templateOrdinals(note, type));
    const empty = existing.filter((c) => !generated.has(ordOf(note, c.kind))).sort((a, b) => ordOf(note, a.kind) - ordOf(note, b.kind));
    if (!empty.length) continue;
    const allEmpty = empty.length === existing.length;
    const taken = allEmpty ? empty.slice(1) : empty;
    out.push({ note, empty: taken, names: taken.map((c) => cardName(type, ordOf(note, c.kind))), allEmpty });
  }
  return out.sort((a, b) => a.note.id.localeCompare(b.note.id, 'en', { numeric: true }));
}

/** What Empty Cards would delete now. */
export async function loadEmptyCards(store: NoteStore): Promise<NoteWithEmptyCards[]> {
  const [notes, cards, types] = await Promise.all([store.listNotes(), store.listCards(), store.listNoteTypes()]);
  return findEmptyCards(notes, cards, types);
}

/** Deletes the empty cards `found` names, in the kept collection and Franki's copy. How many it deleted. */
export async function deleteEmptyCards(store: NoteStore, found: NoteWithEmptyCards[], now: Date = new Date()): Promise<number> {
  if (!(await store.keptCollection())) throw new NoteRefused(NO_COLLECTION);
  const gone = found.flatMap((n) => n.empty);
  if (!gone.length) return 0;
  await store.lockAnki(() => store.withSyncConnection((db) => deleteAnkiCards(db, gone.map((c) => Number(c.ankiId)), now)));
  const goneIds = new Set(gone.map((c) => c.id));
  const all = await store.listCards();
  const notes = found.map((n) => n.note);
  const noteIds = new Set(notes.map((n) => n.id));
  // The cards each note keeps; the ones left out are retired, as a sync does with cards Anki deleted.
  await store.upsertNotesAndCards(notes, all.filter((c) => noteIds.has(c.noteId) && !c.retired && !goneIds.has(c.id)));
  return gone.length;
}

/** `deleteEmptyCards`, recorded for Undo. */
export async function deleteEmptyCardsRecorded(store: NoteStore, found: NoteWithEmptyCards[], now: Date = new Date()) {
  const cids = found.flatMap((n) => n.empty).map((c) => Number(c.ankiId));
  return recorded(store, {
    label: 'Delete empty cards',
    franki: { noteIds: found.map((n) => n.note.id), tables: ['notes', 'cards'] },
    ankiKeys: async (): Promise<AnkiRowKeys> => ({ cards: cids.map((c) => [c]), graves: cids.map((c) => [c, GRAVE_TYPE.card]) }),
    onlyChanged: true,
  }, () => deleteEmptyCards(store, found, now), (n) => (n === 1 ? 'Deleted 1 empty card.' : `Deleted ${n.toLocaleString('en-US')} empty cards.`), now);
}
