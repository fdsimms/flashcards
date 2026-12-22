import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { undoChange } from '../../src/anki/changeUndo';
import { buildExport } from '../../src/anki/collection';
import { deleteEmptyCardsRecorded, loadEmptyCards } from '../../src/anki/emptyCards';
import type { NoteStore } from '../../src/anki/noteService';
import { MemoryRepo } from '../../src/db/repo';
import { importAnkiJson } from '../../src/import/ankiJson';
import { reconcileIds } from '../../src/import/reconcile';
import { readCollectionRows } from '../support/ankiRows';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURES = join(__dirname, '..', 'fixtures', 'anki');
const vectors = JSON.parse(readFileSync(join(FIXTURES, 'empty-cards-vectors.json'), 'utf8')) as {
  setup: string[]; notes: { note: number; cards: number[]; allEmpty: boolean }[];
};
const NOW = new Date(2026, 10, 20, 12);
const LATER = new Date(2026, 10, 20, 12, 5);

/** The fixture collection after the vectors' setup SQL, kept and imported into Franki as the app does. */
async function franki() {
  const kept = join(mkdtempSync(join(tmpdir(), 'emptycards-')), 'collection.anki2');
  copyFileSync(join(FIXTURES, 'collection.anki2'), kept);
  const withDb = async <T,>(fn: (db: Awaited<ReturnType<typeof nodeSyncDb>>) => Promise<T>) => {
    const db = await nodeSyncDb(kept, { unicase: true });
    try { return await fn(db); } finally { db.close(); }
  };
  await withDb(async (db) => { for (const sql of vectors.setup) await db.run(sql); });
  const repo = new MemoryRepo();
  const data = reconcileIds(importAnkiJson(buildExport(await readCollectionRows(kept)), { now: NOW }), [], []);
  await repo.saveNoteTypes(data.noteTypes ?? []);
  await repo.applyAnkiCollection(data.notes, data.cards);
  const store = Object.assign(repo, { keptCollection: async () => ({}), lockAnki: <T,>(fn: () => Promise<T>) => fn(), ankiLockState: () => ({ runs: 0, held: false }), withSyncConnection: withDb }) as NoteStore & MemoryRepo;
  const dump = () => withDb(async (db) => ({
    cards: (await db.all<{ id: number }>('SELECT * FROM cards ORDER BY id')).map((r) => JSON.stringify(r)),
    graves: await db.all<{ oid: number; type: number; usn: number }>('SELECT oid, type, usn FROM graves ORDER BY oid'),
    notes: (await db.all<{ id: number }>('SELECT id FROM notes ORDER BY id')).length,
  }));
  return { store, dump };
}

describe('Empty Cards', () => {
  it('finds the cards Anki finds, keeping the first card of a note whose every card is empty', async () => {
    const { store } = await franki();
    const found = await loadEmptyCards(store);
    expect(found.map((n) => ({ note: Number(n.note.id), allEmpty: n.allEmpty }))).toEqual(vectors.notes.map((n) => ({ note: n.note, allEmpty: n.allEmpty })));
    for (const v of vectors.notes) {
      const n = found.find((f) => Number(f.note.id) === v.note)!;
      // Anki's "Keep notes": a note with nothing but empty cards keeps card_ids[0].
      expect(n.empty.map((c) => Number(c.ankiId))).toEqual(v.allEmpty ? v.cards.slice(1) : v.cards);
    }
  });

  it('deletes them with graves, keeps the notes and review history, and Undo puts them back', async () => {
    const { store, dump } = await franki();
    const before = await dump();
    const found = await loadEmptyCards(store);
    const gone = found.flatMap((n) => n.empty.map((c) => Number(c.ankiId)));
    const { result, change } = await deleteEmptyCardsRecorded(store, found, NOW);
    expect(result).toBe(gone.length);
    expect(change!.summary).toBe(`Deleted ${gone.length} empty cards.`);
    const after = await dump();
    expect(after.notes).toBe(before.notes);
    expect(after.cards.length).toBe(before.cards.length - gone.length);
    expect(after.graves).toEqual(gone.sort().map((oid) => ({ oid, type: 0, usn: -1 })));
    expect([...store.cards.values()].filter((c) => gone.includes(Number(c.ankiId))).every((c) => c.retired)).toBe(true);
    // Only the note with nothing on any card is left, its one card kept.
    expect((await loadEmptyCards(store)).map((n) => ({ id: n.note.id, empty: n.empty.length, allEmpty: n.allEmpty }))).toEqual(found.filter((n) => n.allEmpty).map((n) => ({ id: n.note.id, empty: 0, allEmpty: true })));

    expect(await undoChange(store, change!, LATER)).toBe(true);
    expect(await dump()).toEqual(before);
    expect((await loadEmptyCards(store)).map((n) => n.note.id)).toEqual(found.map((n) => n.note.id));
  });
});
