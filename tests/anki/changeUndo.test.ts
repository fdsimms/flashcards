import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { deleteDeckRecorded, deleteNotesRecorded, recaptureAfter, redoChange, saveNoteRecorded, setCardStatesRecorded, undoChange } from '../../src/anki/changeUndo';
import { setAnkiCardStatesUndoable } from '../../src/anki/cardUndo';
import { buildExport } from '../../src/anki/collection';
import type { NoteStore } from '../../src/anki/noteService';
import type { AnkiLink } from '../../src/db/ankiLink';
import { MemoryRepo } from '../../src/db/repo';
import { importAnkiJson } from '../../src/import/ankiJson';
import { reconcileIds } from '../../src/import/reconcile';
import { readCollectionRows } from '../support/ankiRows';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURE = join(__dirname, '..', 'fixtures', 'anki', 'collection.anki2');
const NOW = new Date(2026, 10, 20, 12);
const LATER = new Date(2026, 10, 20, 12, 5);

async function franki() {
  const dir = mkdtempSync(join(tmpdir(), 'changeundo-'));
  const kept = join(dir, 'collection.anki2');
  copyFileSync(FIXTURE, kept);
  const repo = new MemoryRepo();
  const data = reconcileIds(importAnkiJson(buildExport(await readCollectionRows(kept)), { now: NOW }), [], []);
  await repo.saveNoteTypes(data.noteTypes ?? []);
  await repo.applyAnkiCollection(data.notes, data.cards);
  const withDb = async <T,>(fn: (db: Awaited<ReturnType<typeof nodeSyncDb>>) => Promise<T>) => {
    const db = await nodeSyncDb(kept, { unicase: true });
    try { return await fn(db); } finally { db.close(); }
  };
  const store = Object.assign(repo, {
    keptCollection: async () => ({}),
    lockAnki: <T,>(fn: () => Promise<T>) => fn(),
    ankiLockState: () => ({ runs: 0, held: false }),
    withSyncConnection: withDb,
    setAnkiCardStates: async (changes: Parameters<AnkiLink['setAnkiCardStates']>[0], now: Date) => {
      await withDb((db) => setAnkiCardStatesUndoable(db, changes.map((c) => ({ cid: Number(c.ankiId), state: c.state })), now));
    },
  }) as NoteStore & MemoryRepo & Pick<AnkiLink, 'setAnkiCardStates'>;
  /** Every table of the collection but `col`, whose modified stamp a change and its undo both move. */
  const dump = () => withDb(async (db) => {
    const out: Record<string, string[]> = {};
    for (const t of ['notes', 'cards', 'revlog', 'graves', 'decks', 'deck_config', 'config', 'tags', 'notetypes', 'fields', 'templates']) {
      out[t] = (await db.all<Record<string, unknown>>(`SELECT * FROM ${t}`)).map((r) => JSON.stringify(r, (_k, v) => (v instanceof Uint8Array ? [...v] : v)))
        .sort();
    }
    return out;
  });
  const run = (sql: string, ...args: (string | number)[]) => withDb((db) => db.run(sql, ...args).then(() => undefined));
  const row = (sql: string, ...args: (string | number)[]) => withDb((db) => db.first<{ usn: number }>(sql, ...args));
  /** Franki's own copy of everything a change can touch. */
  const sorted = <T,>(rows: T[]) => rows.map((r) => JSON.stringify(r)).sort();
  const mine = async () => ({
    notes: sorted([...store.notes.values()]), cards: sorted([...store.cards.values()]), reviews: sorted([...store.reviews]),
    practice: sorted(store.practice), pairs: sorted(store.confusedPairs), params: sorted([...store.deckParams]), settings: sorted([...store.deckSettings]),
  });
  return { store, dump, run, row, mine };
}

const THAI_NOTE = '1794408858013'; // two review cards
const THAI_CARD = '1794408858014';

describe('Undo and Redo outside Review', () => {
  it('puts a deleted note back exactly, its review history included, and Redo deletes it again', async () => {
    const { store, dump, mine } = await franki();
    const cardId = [...store.cards.values()].find((c) => c.noteId === THAI_NOTE)!.id;
    const reviewId = await store.addReview({ cardId, rating: 3, reviewedAt: NOW.toISOString(), state: 2, due: NOW.toISOString(), stability: 5, difficulty: 5 });
    const [ankiBefore, frankiBefore] = [await dump(), await mine()];

    const { result, change } = await deleteNotesRecorded(store, [THAI_NOTE], NOW);
    expect(result.deleted).toEqual([THAI_NOTE]);
    expect(change!.summary).toBe('Deleted the note.');
    expect(change!.label).toBe('Delete note');
    const [ankiAfter, frankiAfter] = [await dump(), await mine()];
    expect(ankiAfter.graves.length).toBe(3);

    expect(await undoChange(store, change!, LATER)).toBe(true);
    expect(await dump()).toEqual(ankiBefore);
    expect(await mine()).toEqual(frankiBefore);
    expect(store.reviews.get(reviewId)?.cardId).toBe(cardId);

    expect(await redoChange(store, change!, LATER)).toBe(true);
    expect(await dump()).toEqual(ankiAfter);
    expect(await mine()).toEqual(frankiAfter);
  });

  it('refuses once a sync has sent the change, or a second time in a row, and changes nothing', async () => {
    const { store, dump, run, mine } = await franki();
    const { change } = await deleteNotesRecorded(store, [THAI_NOTE], NOW);
    expect(await undoChange(store, change!, LATER)).toBe(true);
    expect(await undoChange(store, change!, LATER)).toBe(false);

    const again = (await deleteNotesRecorded(store, [THAI_NOTE], NOW)).change!;
    // What a sync does to the graves it sends: the server's usn.
    await run('UPDATE graves SET usn = 12');
    const [anki, own] = [await dump(), await mine()];
    expect(await undoChange(store, again, LATER)).toBe(false);
    expect(await dump()).toEqual(anki);
    expect(await mine()).toEqual(own);
  });

  it("undoes a note's edit, taking a tag it registered out of the tag list", async () => {
    const { store, dump, mine } = await franki();
    const note = (await store.getNote(THAI_NOTE))!;
    const [ankiBefore, frankiBefore] = [await dump(), await mine()];
    const { change } = await saveNoteRecorded(store, { id: note.id, deck: note.deck, model: note.model, fields: { ...note.fields }, tags: [...note.tags, 'brandnew'] }, NOW);
    expect(change!.summary).toBe('Saved the note.');
    expect((await dump()).tags.some((t) => t.includes('brandnew'))).toBe(true);
    const ankiAfter = await dump();
    expect(await undoChange(store, change!, LATER)).toBe(true);
    expect(await dump()).toEqual(ankiBefore);
    expect(await mine()).toEqual(frankiBefore);
    expect(await redoChange(store, change!, LATER)).toBe(true);
    expect(await dump()).toEqual(ankiAfter);
  });

  it('refuses an edit undone after its card was answered, until that answer is undone', async () => {
    const { store, run, row } = await franki();
    const note = (await store.getNote(THAI_NOTE))!;
    const { change } = await saveNoteRecorded(store, { id: note.id, deck: note.deck, model: note.model, fields: { ...note.fields }, tags: [...note.tags, 'edited'] }, NOW);
    const card = store.cards.get([...store.cards.values()].find((c) => c.noteId === THAI_NOTE)!.id)!;
    const { usn } = (await row('SELECT usn FROM cards WHERE id = ?', Number(THAI_CARD)))!;
    // An answer changes the card in both places.
    await store.saveCard({ ...card, sched: { ...card.sched, reps: card.sched.reps + 1 } });
    await run('UPDATE cards SET reps = reps + 1, usn = -1 WHERE id = ?', Number(THAI_CARD));
    expect(await undoChange(store, change!, LATER)).toBe(false);
    // Undoing the answer puts both back exactly, as Review's undo does (mod and usn too), and the edit can go.
    await store.saveCard(card);
    await run('UPDATE cards SET reps = reps - 1, usn = ? WHERE id = ?', usn, Number(THAI_CARD));
    expect(await undoChange(store, change!, LATER)).toBe(true);
    expect((await store.getNote(THAI_NOTE))!.tags).toEqual(note.tags);
  });

  it.each([['🧠 Trivia'], ['👅 Languages'], ['Filtered Deck 1']])('puts the deleted deck %s back exactly, and Redo deletes it again', async (deck) => {
    const { store, dump, mine } = await franki();
    await store.saveDeckSettings(deck, { collapsed: true } as never);
    const [ankiBefore, frankiBefore] = [await dump(), await mine()];
    const { change } = await deleteDeckRecorded(store, deck, 4, async () => {}, NOW);
    expect(change!.label).toBe('Delete deck');
    expect(change!.summary).toBe(`Deleted "${deck}" and its 4 cards.`);
    const [ankiAfter, frankiAfter] = [await dump(), await mine()];
    expect(ankiAfter.decks.length).toBeLessThan(ankiBefore.decks.length);
    expect(await undoChange(store, change!, LATER)).toBe(true);
    expect(await dump()).toEqual(ankiBefore);
    expect(await mine()).toEqual(frankiBefore);
    expect(await redoChange(store, change!, LATER)).toBe(true);
    expect(await dump()).toEqual(ankiAfter);
    expect(await mine()).toEqual(frankiAfter);
  });

  it('undoes Suspend all', async () => {
    const { store, dump, mine } = await franki();
    const targets = [...store.cards.values()].filter((c) => !c.retired);
    const [ankiBefore, frankiBefore] = [await dump(), await mine()];
    const { change } = await setCardStatesRecorded(store, targets, (s) => ({ ...s, suspended: true }), { now: NOW, dayStartsAtHour: 4, label: 'Suspend all', summary: 'Suspended 10 cards in Thai.' });
    expect([...store.cards.values()].filter((c) => !c.retired).every((c) => c.suspended)).toBe(true);
    expect(await undoChange(store, change!, LATER)).toBe(true);
    expect(await dump()).toEqual(ankiBefore);
    expect(await mine()).toEqual(frankiBefore);
  });

  it('takes back a note added, its cards and the tag it registered, and Redo adds it again', async () => {
    const { store, dump, mine } = await franki();
    const [ankiBefore, frankiBefore] = [await dump(), await mine()];
    const { result, change } = await saveNoteRecorded(store, { deck: '🧠 Trivia', model: 'Basic', fields: { Front: 'Capital of Uruguay?', Back: 'Montevideo' }, tags: ['geo'] }, NOW);
    expect(change!.label).toBe('Add note');
    expect(change!.summary).toBe('Added the note.');
    const [ankiAfter, frankiAfter] = [await dump(), await mine()];
    expect(ankiAfter.notes.length).toBe(ankiBefore.notes.length + 1);
    expect(await undoChange(store, change!, LATER)).toBe(true);
    expect(await dump()).toEqual(ankiBefore);
    expect(await mine()).toEqual(frankiBefore);
    expect(await store.getNote(result.id)).toBeUndefined();
    expect(await redoChange(store, change!, LATER)).toBe(true);
    expect(await dump()).toEqual(ankiAfter);
    expect(await mine()).toEqual(frankiAfter);
  });

  it("folds a new note's background save into its add (recaptureAfter)", async () => {
    const { store, dump } = await franki();
    const ankiBefore = await dump();
    const { result, change } = await saveNoteRecorded(store, { deck: '🧠 Trivia', model: 'Basic', fields: { Front: 'Capital of Uruguay?', Back: 'Montevideo' }, tags: [] }, NOW);
    // As the recording does once it's made: the note saved again.
    await saveNoteRecorded(store, { ...result, fields: { ...result.fields, Back: 'Montevideo [sound:montevideo.mp3]' } }, NOW);
    expect(await undoChange(store, change!, LATER)).toBe(false);
    const amended = (await recaptureAfter(store, change!))!;
    expect(await undoChange(store, amended, LATER)).toBe(true);
    expect(await dump()).toEqual(ankiBefore);
  });

  it('puts back a config value written as part of a delete (Delete skill cards turning automatic adding off)', async () => {
    const { store, dump, run } = await franki();
    await run("INSERT INTO config (KEY, usn, mtime_secs, val) VALUES ('frankiSkillCards', 0, 1, X'7B7D')");
    const ankiBefore = await dump();
    const { change } = await deleteNotesRecorded(store, [THAI_NOTE], NOW, {
      config: ['frankiSkillCards'],
      also: () => run("UPDATE config SET val = X'7B2261223A317D', usn = -1 WHERE KEY = 'frankiSkillCards'"),
    });
    expect(await undoChange(store, change!, LATER)).toBe(true);
    expect(await dump()).toEqual(ankiBefore);
  });

  it('records nothing for a change that changed nothing', async () => {
    const { store } = await franki();
    const note = (await store.getNote(THAI_NOTE))!;
    const { change } = await saveNoteRecorded(store, { id: note.id, deck: note.deck, model: note.model, fields: { ...note.fields }, tags: [...note.tags] }, NOW);
    expect(change).toBeUndefined();
  });
});
