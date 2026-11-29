import { bulkSummary, cardsOfNotes, notesAfter, repositionPositions, type BulkAction } from '../core/browseActions';
import type { CardState } from '../core/cardState';
import { Refusal } from '../core/failure';
import type { Card, Note } from '../core/types';
import { moveAnkiNotes, repositionAnkiCards, setAnkiNoteTags } from './bulkWrites';
import { readCardRows, setCardStatesUndoable } from './cardUndo';
import { recorded } from './changeUndo';
import { ankiDeckId } from './noteWrites';
import type { NoteStore } from './noteService';
import { forgetCards, setDueDates } from './rescheduleService';
import { noteRowKeys, type AnkiRowKeys } from './rowUndo';

/**
 * Browse's Select mode (src/core/browseActions.ts): an action on the notes picked, in the kept Anki
 * collection as Anki writes it and in Franki's tables. `runBulkActionRecorded` puts it on the app's
 * Undo (src/anki/changeUndo.ts), which takes it back the way it takes back a deleted note.
 */

/** Why an action can't be done, with what to do, to show as it is. */
export class BulkRefused extends Refusal {}

export interface BulkResult {
  /** What it did, as the bar says it. */
  summary: string;
  /** The collection didn't take it, though Franki did (it was busy, or the change failed there). */
  ankiError?: unknown;
}

const stateChange = (a: BulkAction): ((s: CardState) => CardState) | undefined => {
  switch (a.kind) {
    case 'suspend': return (s) => ({ ...s, suspended: true });
    case 'unsuspend': return (s) => ({ ...s, suspended: false });
    case 'bury': return (s) => ({ ...s, buried: true });
    case 'flag': return (s) => ({ ...s, flag: a.flag });
    default: return undefined;
  }
};

/** The Anki note ids of Franki's notes, through their cards' Anki ids. */
export async function ankiNoteIds(store: NoteStore, cards: Card[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const withAnki = cards.filter((c) => c.ankiId);
  if (!withAnki.length || !(await store.keptCollection())) return out;
  const rows = await store.withSyncConnection((db) => readCardRows(db, withAnki.map((c) => Number(c.ankiId))));
  const known = new Set(rows.map((r) => r.cid));
  await store.withSyncConnection(async (db) => {
    for (const c of withAnki) {
      if (out.has(c.noteId) || !known.has(Number(c.ankiId))) continue;
      const r = await db.first<{ nid: number }>('SELECT nid FROM cards WHERE id = ?', Number(c.ankiId));
      if (r) out.set(c.noteId, Number(r.nid));
    }
  });
  return out;
}

/** Does `action` to the notes picked, in Browse's order. */
export async function runBulkAction(
  store: NoteStore, noteIds: string[], action: BulkAction, ctx: { now: Date; dayStartsAtHour: number; random?: () => number },
): Promise<BulkResult> {
  const { now } = ctx;
  const allNotes = new Map((await store.listNotes()).map((n) => [n.id, n]));
  const notes = noteIds.map((id) => allNotes.get(id)).filter((n): n is Note => !!n);
  const cards = cardsOfNotes(notes.map((n) => n.id), await store.listCards());
  const kept = !!(await store.keptCollection());

  const change = stateChange(action);
  if (change) {
    const { cards: after, ankiError } = await setCardStatesUndoable(store, cards, change, now, ctx.dayStartsAtHour);
    return { summary: bulkSummary(action, after.length, notes.length), ankiError };
  }

  if (action.kind === 'dueDate' || action.kind === 'forget') {
    // Set Due Date and Forget as Review's menu does them, on every card at once.
    const r = action.kind === 'dueDate'
      ? await setDueDates(store, cards, action.spec, now, ctx.random)
      : await forgetCards(store, cards, { resetCounts: action.resetCounts }, now);
    return { summary: bulkSummary(action, r.cards.length, notes.length) };
  }

  if (action.kind === 'reposition') {
    const fresh = cards.filter((c) => c.sched.state === 0 && (!action.cardIds || action.cardIds.includes(c.id)));
    if (!fresh.length) throw new BulkRefused('None of these notes has a new card to reposition.');
    const inAnki = kept ? fresh.filter((c) => c.ankiId) : [];
    const positions = new Map<string, number>();
    if (inAnki.length) {
      const moved = await store.lockAnki(() => store.withSyncConnection((db) => repositionAnkiCards(db, inAnki.map((c) => Number(c.ankiId)), action, now, ctx.random)));
      // Every card it moved, those it shifted along too, by Franki's id.
      for (const c of await store.listCards()) {
        const p = c.ankiId ? moved.get(Number(c.ankiId)) : undefined;
        if (p !== undefined) positions.set(c.id, p);
      }
    }
    // A card Anki doesn't have takes a place the same way, among Franki's own.
    const own = fresh.filter((c) => !inAnki.includes(c));
    const ownPositions = repositionPositions(own.map((c) => c.noteId), action.start, action.step, action.randomize, ctx.random);
    for (const c of own) positions.set(c.id, ownPositions.get(c.noteId)!);
    for (const c of (await store.listCards()).filter((x) => positions.has(x.id))) await store.saveCard({ ...c, position: positions.get(c.id) });
    return { summary: bulkSummary(action, fresh.length, notes.length) };
  }

  // A change of deck or tags: the notes it changes.
  const changed = notesAfter(notes, action);
  if (!changed.length) {
    return { summary: action.kind === 'deck' ? `These notes are in ${action.deck} already.` : action.kind === 'addTags' ? 'These notes have those tags already.' : 'None of these notes has those tags.' };
  }
  const changedIds = new Set(changed.map((n) => n.id));
  const changedCards = cards.filter((c) => changedIds.has(c.noteId));
  const nids = kept ? await ankiNoteIds(store, changedCards) : new Map<string, number>();
  if (action.kind === 'deck') {
    if (nids.size) {
      await store.lockAnki(() => store.withSyncConnection(async (db) => {
        const deckId = await ankiDeckId(db, action.deck);
        if (deckId === null) throw new BulkRefused(`The Anki collection has no deck called "${action.deck}". Sync, then try again.`);
        await moveAnkiNotes(db, [...nids.values()], deckId, now);
      }));
    }
  } else if (nids.size) {
    const tagsOf = new Map(changed.filter((n) => nids.has(n.id)).map((n) => [nids.get(n.id)!, n.tags]));
    await store.lockAnki(() => store.withSyncConnection((db) => setAnkiNoteTags(db, tagsOf, now)));
  }
  // Franki's copy: the notes, and for a move every card of theirs at home in the new deck, as saveNote moves one.
  const theirCards = (await store.listCards()).filter((c) => changedIds.has(c.noteId));
  const moved = action.kind === 'deck'
    ? theirCards.map((c) => ({ ...c, deck: undefined, filteredDeck: undefined, filteredDue: undefined, previewDue: undefined }))
    : theirCards;
  await store.upsertNotesAndCards(changed, moved);
  if (action.kind === 'deck') for (const c of moved.filter((m) => m.retired)) await store.saveCard(c);
  return { summary: bulkSummary(action, theirCards.filter((c) => !c.retired).length, changed.length) };
}

const BULK_LABEL: Record<BulkAction['kind'], string> = {
  suspend: 'Suspend', unsuspend: 'Unsuspend', bury: 'Bury', flag: 'Flag', deck: 'Change deck', addTags: 'Add tags',
  removeTags: 'Remove tags', dueDate: 'Set due date', forget: 'Forget', reposition: 'Reposition',
};

/**
 * `runBulkAction`, recorded for the app's Undo. Its rows: the notes picked with their cards (and every
 * new card, which Reposition's shift can move), the review log rows Set Due Date and Forget add, the
 * new-card position Forget moves, and the tag list a new tag joins.
 */
export async function runBulkActionRecorded(
  store: NoteStore, noteIds: string[], action: BulkAction, ctx: { now: Date; dayStartsAtHour: number; random?: () => number },
) {
  const [notes, cards] = await Promise.all([store.listNotes(), store.listCards()]);
  const picked = new Set(noteIds);
  const shifts = action.kind === 'reposition' && action.shift;
  // Reposition's shift moves new cards of any note along.
  const scopeNotes = shifts ? [...new Set([...noteIds, ...cards.filter((c) => c.sched.state === 0).map((c) => c.noteId)])] : noteIds;
  const typed = action.kind === 'addTags' || action.kind === 'removeTags' ? action.tags : [];
  const tags = [...typed, ...notes.filter((n) => picked.has(n.id)).flatMap((n) => n.tags)];
  let nids: number[] | undefined;
  let lastRevlog = 0;
  return recorded(store, {
    label: BULK_LABEL[action.kind],
    franki: { noteIds: scopeNotes, tables: ['notes', 'cards', 'reviews'] },
    ankiKeys: async (db, result) => {
      if (!nids) {
        nids = [...(await ankiNoteIds(store, cards.filter((c) => picked.has(c.noteId)))).values()];
        lastRevlog = Number((await db.first<{ m: number | null }>('SELECT max(id) AS m FROM revlog'))?.m ?? 0);
      }
      const keys: AnkiRowKeys = await noteRowKeys(db, nids, tags);
      if (shifts) keys.cards = [...(keys.cards ?? []), ...(await db.all<{ id: number }>('SELECT id FROM cards WHERE type = 0')).map((r) => [Number(r.id)])];
      // The rows Set Due Date and Forget log ("Manual"), new since the change began.
      if (result) keys.revlog = (await db.all<{ id: number }>('SELECT id FROM revlog WHERE id > ?', lastRevlog)).map((r) => [Number(r.id)]);
      return keys;
    },
  }, () => runBulkAction(store, noteIds, action, ctx), (r) => r.summary, ctx.now);
}
