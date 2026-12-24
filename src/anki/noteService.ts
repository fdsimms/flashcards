import { isOmnilanguage, makeCards } from '../core/cards';
import { cardStateOf, withCardState, type CardState } from '../core/cardState';
import { untiered } from '../core/deckTree';
import { NOTE_GONE, Refusal } from '../core/failure';
import { checksDuplicate, duplicateOf, notesStillThere } from '../core/noteEditing';
import { withMnemonic } from '../core/leechHint';
import type { Card, Note, NoteType } from '../core/types';
import type { AnkiLink } from '../db/ankiLink';
import { statesSavedAgain, type AnkiLockState } from './ankiLock';
import { ankiCollapsedDecks, setAnkiDeckCollapsed } from './deckWrites';
import type { Repo } from '../db/repo';
import { omnilanguageKindByOrd } from '../import/models';
import { addAnkiNote, ankiDeckId, ankiNoteType, deleteAnkiNotes, editAnkiNote, moveAnkiNote } from './noteWrites';
import type { SyncDb } from './sync/collectionSync';

/**
 * Adding, editing and deleting a note: in the kept Anki collection when the note is Anki's (so
 * Send to Anki and sync carry the change back), and in Franki's own tables either way. A note in
 * a deck the Anki collection doesn't have (a word list imported before imports went into Anki) lives in Franki only.
 *
 * Cards follow Anki's rules: a note gets a card for each template whose front shows something
 * (`makeCards`); an edit adds any card the note now generates, and keeps the rest, studied or not,
 * with their schedules. A card it no longer generates is retired in Franki and stays in Anki, as
 * Anki keeps one (its "empty cards").
 */

/** What the note service needs: Franki's tables, and the kept collection when there is one. */
export interface NoteStore extends Repo {
  keptCollection(): Promise<unknown | null>;
  lockAnki<T>(fn: () => Promise<T>): Promise<T>;
  ankiLockState(): AnkiLockState;
  withSyncConnection<T>(fn: (db: SyncDb) => Promise<T>): Promise<T>;
}

export interface NoteDraft {
  /** Absent when adding. */
  id?: string;
  deck: string;
  model: string;
  fields: Record<string, string>;
  tags: string[];
  /**
   * Save it though another note of the type has the same first field: a word two languages spell
   * the same ("mars" in French and Norwegian), which Anki allows and only warns about. Only for a
   * caller that has already settled the word isn't in this note's own language deck.
   */
  allowDuplicate?: boolean;
}

/** A note that can't be saved, with the reason to show beside it. */
export class NoteRefused extends Refusal {}

/** A refusal because another note of the type already has this first field: this one note can be skipped, where other refusals (no deck, no cards) apply to every note. */
export class DuplicateNote extends NoteRefused {
  /** The deck that already has the note, as stored. */
  constructor(message: string, readonly deck: string) {
    super(message);
  }
}

/** The refusal for anything that writes into the kept Anki collection when Franki doesn't have one. */
export const NO_COLLECTION = "There's no Anki collection in Franki yet. Bring it in from Settings, Anki, then try again.";

/** The cards a note would have (new ones), the way Franki generates them. */
export function cardsFor(note: Note, noteTypes: Map<string, NoteType>, now: Date): Card[] {
  return makeCards(note, now, isOmnilanguage(note) ? undefined : noteTypes.get(note.model));
}

/** The Anki template ordinal a Franki card kind stands for. */
export function ordOf(note: Note, kind: Card['kind']): number {
  if (isOmnilanguage(note)) return omnilanguageKindByOrd.indexOf(kind as (typeof omnilanguageKindByOrd)[number]);
  return kind.startsWith('t') ? Number(kind.slice(1)) : 0;
}

/**
 * An id for a note made in Franki. Notes added together share one `now`, which leaves only the four random characters
 * to tell them apart, so one that's taken is drawn again: saving under it would replace the note that has it.
 */
async function frankiNoteId(store: Pick<Repo, 'getNote'>, now: Date): Promise<string> {
  for (;;) {
    const id = `franki:${now.getTime().toString(36)}${Math.floor(Math.random() * 36 ** 4).toString(36).padStart(4, '0')}`;
    if (!await store.getNote(id)) return id;
  }
}

/**
 * For a change a person makes on a screen, call `saveNoteRecorded` (changeUndo.ts) instead, so it joins Undo (useUndo.ts).
 */
export async function saveNote(store: NoteStore, draft: NoteDraft, now: Date = new Date()): Promise<Note> {
  const noteTypes = await store.listNoteTypes();
  const noteType = noteTypes.get(draft.model);
  const existing = draft.id ? await store.getNote(draft.id) : undefined;
  if (draft.id && !existing) throw new NoteRefused(NOTE_GONE);
  // An edit can move the note to another deck; it can't change its note type.
  const note: Note = { id: draft.id ?? '', deck: draft.deck, model: existing?.model ?? draft.model, fields: draft.fields, tags: draft.tags };
  // A note whose first field another note of its type already has is refused, as Anki's duplicate
  // check would flag it (an edit only when it changes that field, `checksDuplicate`).
  const firstField = noteType?.fields[0] ?? Object.keys(draft.fields)[0];
  if (firstField && !draft.allowDuplicate && checksDuplicate(existing, { deck: note.deck, model: note.model, fields: draft.fields }, firstField)) {
    const [all, cards] = await Promise.all([store.listNotes(), store.listCards()]);
    const other = duplicateOf(notesStillThere(all, cards), { id: existing?.id, deck: note.deck, model: note.model, fields: draft.fields }, firstField);
    if (other) throw new DuplicateNote(`${untiered(other.deck)} already has a note with this ${firstField}, so this one wasn't saved.`, other.deck);
  }
  const generated = cardsFor(note, noteTypes, now);
  if (!generated.length) {
    throw new NoteRefused(isOmnilanguage(note)
      ? 'This note makes no cards. Fill in Entry, or turn off SuppressFrontCard.'
      : 'This note makes no cards: every card type\'s front would be blank. Fill in the field its front shows.');
  }

  const oldCards = existing ? (await store.listCards(existing.deck)).filter((c) => c.noteId === existing.id) : [];
  const ords = generated.map((c) => ordOf(note, c.kind)).filter((o) => o >= 0);
  const fieldOrder = noteType?.fields.length ? noteType.fields : Object.keys(draft.fields);
  let ankiIds = new Map<number, string>();

  if (await store.keptCollection()) {
    const isAnkiNote = existing ? oldCards.some((c) => c.ankiId) : true;
    if (isAnkiNote) {
      const result = await store.lockAnki(() => store.withSyncConnection(async (db) => {
        const nt = await ankiNoteType(db, note.model, fieldOrder);
        if (!nt) return null;
        if (existing) {
          const nid = await ankiNoteIdOf(db, oldCards);
          if (nid === null) return { refused: "This note's cards aren't in the Anki collection anymore, so it can't be changed there. Sync, then try again." };
          // Moved first, so a card the edit adds lands in the new deck.
          if (note.deck !== existing.deck) {
            const deckId = await ankiDeckId(db, note.deck);
            if (deckId === null) return { refused: `The Anki collection has no deck called "${note.deck}", so the note can't move there.` };
            await moveAnkiNote(db, nid, deckId, now);
          }
          const added = await editAnkiNote(db, { nid, noteType: nt, fields: note.fields, tags: note.tags, ords, now });
          return { nid, added };
        }
        const deckId = await ankiDeckId(db, note.deck);
        if (deckId === null) return null;
        const r = await addAnkiNote(db, { noteType: nt, deckId, fields: note.fields, tags: note.tags, ords, now });
        return { nid: r.nid, added: r.cards };
      }));
      if (result && 'refused' in result) throw new NoteRefused(result.refused);
      if (result) {
        if (!existing) note.id = String(result.nid);
        ankiIds = new Map(result.added.map((c) => [c.ord, String(c.id)]));
      } else if (existing) {
        throw new NoteRefused(`The Anki collection has no note type called "${note.model}", so this note can't be changed there.`);
      }
    }
  }
  if (!note.id) note.id = await frankiNoteId(store, now);

  // Keep every card the note already has as it is (schedule, suspension, its Anki card); a new one
  // takes the Anki card just made for it.
  const byId = new Map(oldCards.map((c) => [c.id, c]));
  const cards = cardsFor(note, noteTypes, now).map((c) => {
    const old = byId.get(c.id);
    // Moving the note moves every card of it, as in Anki, so none keeps a deck of its own, and a
    // card in a filtered deck is taken out of it first (`moveAnkiNote`).
    const moved = existing && note.deck !== existing.deck
      ? { deck: undefined, filteredDeck: undefined, filteredDue: undefined, previewDue: undefined } : {};
    if (old) return { ...old, retired: false, ...moved };
    const ankiId = ankiIds.get(ordOf(note, c.kind));
    return ankiId ? { ...c, ankiId } : c;
  });
  await store.upsertNotesAndCards([note], cards);
  return note;
}

/**
 * Saves new fields for many notes at once, as Anki's Find and Replace does (no duplicate check; a card a
 * field now fills in is added, as an edit adds one): every Anki note in one lock, then Franki's copy. A note
 * the change would leave with no card at all is left as it is and named in `refused`, as is one whose
 * Anki note is gone. Tags and decks don't change.
 */
export async function saveEditedNotes(
  store: NoteStore, edits: { note: Note; fields: Record<string, string> }[], now: Date = new Date(),
): Promise<{ saved: Note[]; refused: { note: Note; reason: string }[] }> {
  const noteTypes = await store.listNoteTypes();
  const allCards = await store.listCards();
  const cardsOf = new Map<string, Card[]>();
  for (const c of allCards) cardsOf.set(c.noteId, [...(cardsOf.get(c.noteId) ?? []), c]);
  const refused: { note: Note; reason: string }[] = [];
  const ready: { note: Note; next: Note; ords: number[] }[] = [];
  for (const { note, fields } of edits) {
    const next: Note = { ...note, fields };
    const generated = cardsFor(next, noteTypes, now);
    if (!generated.length) { refused.push({ note, reason: 'It would make no cards.' }); continue; }
    ready.push({ note, next, ords: generated.map((c) => ordOf(next, c.kind)).filter((o) => o >= 0) });
  }
  const ankiIds = new Map<string, Map<number, string>>();
  const gone = new Set<string>();
  if (ready.length && await store.keptCollection()) {
    await store.lockAnki(() => store.withSyncConnection(async (db) => {
      const types = new Map<string, Awaited<ReturnType<typeof ankiNoteType>>>();
      for (const r of ready) {
        const old = cardsOf.get(r.note.id) ?? [];
        if (!old.some((c) => c.ankiId)) continue; // a note of Franki's own
        const nid = await ankiNoteIdOf(db, old);
        if (!types.has(r.next.model)) types.set(r.next.model, await ankiNoteType(db, r.next.model, noteTypes.get(r.next.model)?.fields ?? Object.keys(r.next.fields)));
        const nt = types.get(r.next.model);
        if (nid === null || !nt) { gone.add(r.note.id); continue; }
        const added = await editAnkiNote(db, { nid, noteType: nt, fields: r.next.fields, tags: r.next.tags, ords: r.ords, now });
        ankiIds.set(r.note.id, new Map(added.map((c) => [c.ord, String(c.id)])));
      }
    }));
  }
  const saved: Note[] = [];
  const cards: Card[] = [];
  for (const r of ready) {
    if (gone.has(r.note.id)) { refused.push({ note: r.note, reason: "Its cards aren't in the Anki collection anymore. Sync, then try again." }); continue; }
    const byId = new Map((cardsOf.get(r.note.id) ?? []).map((c) => [c.id, c]));
    const made = ankiIds.get(r.note.id);
    for (const c of cardsFor(r.next, noteTypes, now)) {
      const old = byId.get(c.id);
      const ankiId = made?.get(ordOf(r.next, c.kind));
      cards.push(old ? { ...old, retired: false } : ankiId ? { ...c, ankiId } : c);
    }
    saved.push(r.next);
  }
  if (saved.length) await store.upsertNotesAndCards(saved, cards);
  return { saved, refused };
}

/**
 * The Anki note a Franki note is, found through its cards' Anki ids. Usually the same number as
 * Franki's id, but not always: a note an import matched to one already here (`reconcileIds`, a
 * TSV note later found in the collection) keeps the id Franki gave it.
 */
async function ankiNoteIdOf(db: SyncDb, cards: Card[]): Promise<number | null> {
  for (const c of cards) {
    if (!c.ankiId) continue;
    const row = await db.first<{ nid: number }>('SELECT nid FROM cards WHERE id = ?', Number(c.ankiId));
    if (row) return row.nid;
  }
  return null;
}

/**
 * Anki's guid of each note in `cards` that's in the kept collection, by Franki's note id: what a
 * text export writes in its GUID column, so Anki's own import finds the note it already has.
 * Franki's id is Anki's note id (or one an import gave it), which Anki doesn't match on.
 */
export async function ankiGuids(store: NoteStore, cards: Card[]): Promise<Map<string, string>> {
  const noteOf = new Map(cards.filter((c) => c.ankiId).map((c) => [Number(c.ankiId), c.noteId]));
  if (!noteOf.size || !(await store.keptCollection())) return new Map();
  const rows = await store.lockAnki(() => store.withSyncConnection((db) =>
    db.all<{ cid: number; guid: string }>('SELECT c.id AS cid, n.guid FROM cards c JOIN notes n ON n.id = c.nid')));
  const out = new Map<string, string>();
  for (const r of rows) {
    const noteId = noteOf.get(r.cid);
    if (noteId !== undefined && !out.has(noteId)) out.set(noteId, r.guid);
  }
  return out;
}

/**
 * For a change a person makes on a screen, call `deleteNotesRecorded` (changeUndo.ts) instead, so it joins Undo (useUndo.ts).
 */
export async function deleteNote(store: NoteStore, noteId: string, now: Date = new Date()): Promise<void> {
  const note = await store.getNote(noteId);
  if (!note) return;
  const cards = (await store.listCards(note.deck)).filter((c) => c.noteId === noteId);
  if (cards.some((c) => c.ankiId) && (await store.keptCollection())) {
    await store.lockAnki(() => store.withSyncConnection(async (db) => {
      const nid = await ankiNoteIdOf(db, cards);
      // None of its cards left in Anki: the note is already gone there.
      if (nid !== null) await deleteAnkiNotes(db, [nid], now);
    }));
  }
  await store.deleteNote(noteId);
}

/**
 * Deletes several notes, one at a time, as `deleteNote` does each. A note that can't be deleted
 * doesn't stop the rest: `failed` lists those with the first error, so the screen can say how many stayed.
 * For a change a person makes on a screen, call `deleteNotesRecorded` (changeUndo.ts) instead, so it joins Undo (useUndo.ts).
 */
export async function deleteNotes(store: NoteStore, noteIds: Iterable<string>, now: Date = new Date()): Promise<{ deleted: string[]; failed: string[]; error?: unknown }> {
  const deleted: string[] = [];
  const failed: string[] = [];
  let error: unknown;
  for (const id of new Set(noteIds)) {
    try {
      await deleteNote(store, id, now);
      deleted.push(id);
    } catch (e) {
      failed.push(id);
      error ??= e;
    }
  }
  return { deleted, failed, error };
}

/**
 * Suspends, buries or flags cards: in Franki's tables first, then in the kept collection as Anki
 * writes it (`setAnkiCardStates`), so sync and Send to Anki carry it. The cards come back as saved;
 * `ankiError` says why the collection didn't take the change, which stays made in Franki
 * (`statesSavedAgain`: a sync that held the collection meanwhile doesn't undo it).
 */
export async function setCardStates(
  store: Pick<Repo, 'saveCardState' | 'listCards'> & Pick<AnkiLink, 'setAnkiCardStates' | 'ankiLockState'>,
  targets: Card[], change: (s: CardState) => CardState, now: Date, dayStartsAtHour: number,
): Promise<{ cards: Card[]; ankiError?: unknown }> {
  const cards = targets.map((t) => withCardState(t, change(cardStateOf(t, now, dayStartsAtHour)), now));
  const lockAtStart = store.ankiLockState();
  for (const c of cards) await store.saveCardState(c);
  try {
    await store.setAnkiCardStates(cards.filter((c) => c.ankiId).map((c) => ({ ankiId: c.ankiId!, state: cardStateOf(c, now, dayStartsAtHour) })), now);
  } catch (e) {
    return { cards: await statesSavedAgain(store, cards, lockAtStart), ankiError: e };
  }
  return { cards: await statesSavedAgain(store, cards, lockAtStart) };
}

/**
 * Saves the hint written for a leech in its note's Mnemonic field (`withMnemonic`) and, when the
 * answer suspended the card (its preset's leech action), unsuspends it as Unsuspend does
 * (`setCardStates`), so it's studied again. The hint is saved first: a card that then couldn't be
 * unsuspended comes back as `cardError` with the hint kept, so trying again wouldn't add it twice.
 */
export async function saveLeechHint(
  store: NoteStore & Pick<AnkiLink, 'setAnkiCardStates'>,
  note: Note, hint: string, suspended: Card | undefined, now: Date, dayStartsAtHour: number,
): Promise<{ note: Note; card?: Card; cardError?: unknown; ankiError?: unknown }> {
  const saved = await saveNote(store, { id: note.id, deck: note.deck, model: note.model, fields: withMnemonic(note.fields, hint), tags: note.tags }, now);
  if (!suspended) return { note: saved };
  try {
    const { cards, ankiError } = await setCardStates(store, [suspended], (s) => ({ ...s, suspended: false }), now, dayStartsAtHour);
    return { note: saved, card: cards[0], ankiError };
  } catch (e) {
    return { note: saved, cardError: e };
  }
}

/**
 * The decks collapsed on the deck list: Anki's own flag for each deck in the kept collection
 * (`ankiCollapsedDecks`), else Franki's for a deck Anki doesn't have. Waits while a sync holds the
 * collection, so the deck list loads this on its own.
 */
export async function collapsedDecks(store: NoteStore): Promise<Set<string>> {
  const local = [...(await store.listDeckSettings())].filter(([, s]) => s.collapsed).map(([d]) => d);
  const anki = (await store.keptCollection()) ? await store.lockAnki(() => store.withSyncConnection(ankiCollapsedDecks)) : new Set<string>();
  return new Set([...anki, ...local]);
}

/** Collapses or expands a deck: in Anki's collection when it has the deck (sync carries it), else in Franki's settings. */
export async function setDeckCollapsed(store: NoteStore, deck: string, collapsed: boolean, now: Date = new Date()): Promise<void> {
  const inAnki = (await store.keptCollection())
    ? await store.lockAnki(() => store.withSyncConnection((db) => setAnkiDeckCollapsed(db, deck, collapsed, now)))
    : false;
  const settings = (await store.listDeckSettings()).get(deck) ?? {};
  const local = !inAnki && collapsed ? true : undefined;
  if (settings.collapsed !== local) await store.saveDeckSettings(deck, { ...settings, collapsed: local });
}
