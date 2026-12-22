import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { redoChange, undoChange } from '../../src/anki/changeUndo';
import { buildExport } from '../../src/anki/collection';
import type { NoteStore } from '../../src/anki/noteService';
import {
  applyFindReplaceRecorded, clearUnusedTagsRecorded, deleteTagRecorded, duplicatesIn, loadTags, previewFindReplace, renameTagRecorded,
} from '../../src/anki/upkeepService';
import { MemoryRepo } from '../../src/db/repo';
import { importAnkiJson } from '../../src/import/ankiJson';
import { readCollectionRows } from '../support/ankiRows';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURE = join(__dirname, '..', 'fixtures', 'anki', 'collection.anki2');
const NOW = new Date(2026, 10, 11, 12);
const LATER = new Date(2026, 10, 11, 12, 5);

async function franki() {
  const dir = mkdtempSync(join(tmpdir(), 'upkeep-'));
  const kept = join(dir, 'collection.anki2');
  copyFileSync(FIXTURE, kept);
  const repo = new MemoryRepo();
  const data = importAnkiJson(buildExport(await readCollectionRows(kept)), { now: NOW });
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
  }) as NoteStore & MemoryRepo;
  const sorted = <T,>(rows: T[]) => rows.map((r) => JSON.stringify(r)).sort();
  const dump = async () => ({
    ...(await withDb(async (db) => ({
      notes: sorted(await db.all('SELECT * FROM notes')), cards: sorted(await db.all('SELECT * FROM cards')), tags: sorted(await db.all('SELECT * FROM tags')),
    }))),
    frankiNotes: sorted([...(await store.listNotes())]),
  });
  return { store, dump, withDb };
}

async function roundTrip(store: NoteStore, dump: () => Promise<unknown>, change: Parameters<typeof undoChange>[1], before: unknown) {
  const after = await dump();
  expect(after).not.toEqual(before);
  expect(await undoChange(store, change, LATER)).toBe(true);
  expect(await dump()).toEqual(before);
  expect(await redoChange(store, change, LATER)).toBe(true);
  expect(await dump()).toEqual(after);
}

describe("Browse's upkeep tools", () => {
  it('previews Find and Replace in one field, makes it in Anki and Franki, and takes it back', async () => {
    const { store, dump, withDb } = await franki();
    const ids = (await store.listNotes()).map((n) => n.id);
    const o = { find: 'capital of', replace: 'Capital city of', regex: false, matchCase: false };
    const preview = await previewFindReplace(store, ids, o, { kind: 'fields', field: 'Front' });
    expect(preview.matched).toBe(3);
    expect(preview.notes[0].fields).toEqual([{ field: 'Front', before: 'Capital of Peru?', after: 'Capital city of Peru?' }]);
    const before = await dump();
    const { result, change } = await applyFindReplaceRecorded(store, ids, o, { kind: 'fields', field: 'Front' }, NOW);
    expect(result).toEqual({ changed: 3, refused: [] });
    expect(change!.summary).toBe('Changed 3 notes.');
    const row = await withDb((db) => db.first<{ flds: string; usn: number }>('SELECT flds, usn FROM notes WHERE id = 1794408858016'));
    expect(row).toEqual({ flds: 'Capital city of Peru?\x1fLima', usn: -1 });
    expect((await store.getNote('1794408858016'))!.fields.Front).toBe('Capital city of Peru?');
    await roundTrip(store, dump, change!, before);
  });

  it("leaves a note alone that the replacement would leave with no card, and says so", async () => {
    const { store } = await franki();
    const o = { find: '.+', replace: '', regex: true, matchCase: false };
    const { result } = await applyFindReplaceRecorded(store, ['1794408858016'], o, { kind: 'fields', field: 'Front' }, NOW);
    expect(result.changed).toBe(0);
    expect(result.refused.map((r) => r.reason)).toEqual(['It would make no cards.']);
  });

  it('replaces in tags, then renames and deletes a tag and clears unused ones, each undone', async () => {
    const { store, dump, withDb } = await franki();
    const ids = (await store.listNotes()).map((n) => n.id);
    let before = await dump();
    const tagged = await applyFindReplaceRecorded(store, ids, { find: 'noun', replace: 'nouns', regex: false, matchCase: false }, { kind: 'tags' }, NOW);
    expect(tagged.result.changed).toBe(1);
    expect((await store.getNote('1794408858013'))!.tags).toEqual(['a1', 'nouns']);
    await roundTrip(store, dump, tagged.change!, before);

    before = await dump();
    const renamed = await renameTagRecorded(store, 'a1', 'level::a1', NOW);
    expect(renamed.result).toBe(1);
    expect(await withDb((db) => db.first<{ tags: string }>('SELECT tags FROM notes WHERE id = 1794408858013'))).toEqual({ tags: ' level::a1 nouns ' });
    await roundTrip(store, dump, renamed.change!, before);

    before = await dump();
    const deleted = await deleteTagRecorded(store, 'level', NOW);
    expect(deleted.result).toBe(1);
    expect((await store.getNote('1794408858013'))!.tags).toEqual(['nouns']);
    await roundTrip(store, dump, deleted.change!, before);

    // Rename and Delete take their old tags off the list, as Anki's do; tag Find and Replace leaves "noun" there.
    expect((await loadTags(store)).unused).toEqual(['noun']);
    before = await dump();
    const cleared = await clearUnusedTagsRecorded(store, NOW);
    expect(cleared.result).toBe(1);
    expect((await loadTags(store)).unused).toEqual([]);
    await roundTrip(store, dump, cleared.change!, before);
    expect((await loadTags(store)).counts).toEqual([{ tag: 'nouns', notes: 1 }]);
  });

  it('finds duplicates of a field among the notes shown', async () => {
    const { store } = await franki();
    const o = { find: 'Chile', replace: 'Peru', regex: false, matchCase: false };
    await applyFindReplaceRecorded(store, ['1794408858017'], o, { kind: 'fields', field: 'Front' }, NOW);
    const groups = await duplicatesIn(store, (await store.listNotes()).map((n) => n.id), 'front');
    expect(groups.map((g) => [g.value, g.notes.map((n) => n.id)])).toEqual([['Capital of Peru?', ['1794408858016', '1794408858017']]]);
  });
});
