import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildExport } from '../../src/anki/collection';
import { renameDeck } from '../../src/anki/deckService';
import { addEarCards } from '../../src/anki/earCards';
import { NoteRefused, saveNote, type NoteStore } from '../../src/anki/noteService';
import { setSkillsPaused, setStepStopped, SkillsRefused } from '../../src/anki/skillCards';
import { MemoryRepo } from '../../src/db/repo';
import { importAnkiJson } from '../../src/import/ankiJson';
import { EAR_DECK, EAR_STEPS, earStepOf, keySteps } from '../../src/tools/earTraining/cards';
import { stepsOf } from '../../src/tools/earTraining/questions';
import { readCollectionRows } from '../support/ankiRows';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURE = join(__dirname, '..', 'fixtures', 'anki', 'collection.anki2');
const NOW = new Date(2026, 10, 11, 12);

async function franki(opts: { basic?: boolean } = {}) {
  const kept = join(mkdtempSync(join(tmpdir(), 'ear-')), 'collection.anki2');
  copyFileSync(FIXTURE, kept);
  const repo = new MemoryRepo();
  const data = importAnkiJson(buildExport(await readCollectionRows(kept)), { now: NOW });
  await repo.saveNoteTypes((data.noteTypes ?? []).filter((t) => opts.basic !== false || t.name !== 'Basic'));
  await repo.applyAnkiCollection(data.notes, data.cards);
  const store = Object.assign(repo, {
    keptCollection: async () => ({}),
    lockAnki: <T,>(fn: () => Promise<T>) => fn(),
    ankiLockState: () => ({ runs: 0, held: false }),
    withSyncConnection: async <T,>(fn: (db: Awaited<ReturnType<typeof nodeSyncDb>>) => Promise<T>) => {
      const db = await nodeSyncDb(kept, { unicase: true });
      try { return await fn(db); } finally { db.close(); }
    },
    setAnkiCardStates: async () => {},
  }) as unknown as NoteStore & MemoryRepo & { setAnkiCardStates: () => Promise<void> };
  return { store, anki: () => nodeSyncDb(kept) };
}

const ALL = EAR_STEPS.length;
/** Past each first group, where every other group starts. */
const [CHORDS, NOTES] = [keySteps('chords'), keySteps('notes')];
const add = { dayStartsAtHour: 4, refresh: async () => {}, now: NOW };

/** The ear cards by step, and whether each is suspended. */
const steps = (store: MemoryRepo) => Object.fromEntries([...store.cards.values()].flatMap((c) => {
  const step = earStepOf(store.notes.get(c.noteId)!.tags);
  return step ? [[step.id, !!c.suspended]] : [];
}));
const live = (store: MemoryRepo) => Object.entries(steps(store)).filter(([, suspended]) => !suspended).map(([id]) => id).sort();
const noteOf = (store: MemoryRepo, id: string) => [...store.notes.values()].find((n) => earStepOf(n.tags)?.id === id)!;

describe('adding ear training cards', () => {
  it('makes a deck with no language, in Anki too, with only the first step of each ladder live', async () => {
    const { store, anki } = await franki();
    expect(await addEarCards(store, { ...add, starts: { chords: 1, notes: 0 } })).toEqual({ deck: EAR_DECK, added: ALL - 1 });
    expect(Object.keys(steps(store))).toHaveLength(ALL - 1);
    expect(live(store)).toEqual(['ear-chords-six-minor', 'ear-notes-triad']);
    expect((await store.listDeckSettings()).get(EAR_DECK)?.noteLanguage).toBe('');
    const db = await anki();
    expect((await db.all<{ n: number }>("SELECT COUNT(*) AS n FROM notes WHERE tags LIKE '%skill::drill::ear-%'"))[0].n).toBe(ALL - 1);
    db.close();
  });

  it('adds the rest later to wherever the first ones are now, and nothing twice', async () => {
    const { store } = await franki();
    await addEarCards(store, { ...add, starts: { chords: CHORDS } });
    await renameDeck(store, EAR_DECK, 'Music', async () => {}, NOW);
    expect(await addEarCards(store, { ...add, starts: { chords: CHORDS, notes: NOTES } })).toEqual({ deck: 'Music', added: stepsOf('notes').length - NOTES });
    expect(await addEarCards(store, { ...add, starts: { chords: CHORDS, notes: NOTES } })).toEqual({ deck: 'Music', added: 0 });
  });

  it("isn't stopped by a note of the learner's own that opens the same way", async () => {
    const { store } = await franki();
    await addEarCards(store, { ...add, starts: { notes: NOTES } });
    const { fields } = noteOf(store, 'ear-notes-find-1');
    const other = await franki();
    await saveNote(other.store, { deck: 'Thai', model: 'Basic', fields, tags: [] }, NOW);
    await expect(saveNote(other.store, { deck: 'Thai', model: 'Basic', fields, tags: [] }, NOW)).rejects.toThrow(NoteRefused);
    expect(await addEarCards(other.store, { ...add, starts: { notes: NOTES } })).toMatchObject({ added: stepsOf('notes').length - NOTES });
  });

  it('has the later steps wait even when adding stops part way', async () => {
    const { store } = await franki();
    const onProgress = (done: number) => { if (done === 3) throw new Error('disk full'); };
    await expect(addEarCards(store, { ...add, starts: { chords: 0 }, onProgress })).rejects.toThrow('disk full');
    expect(Object.keys(steps(store))).toHaveLength(3);
    expect(live(store)).toEqual(['ear-chords-main']);
  });

  it('says why when the collection has no Basic note type', async () => {
    const { store } = await franki({ basic: false });
    await expect(addEarCards(store, { ...add, starts: { chords: 0 } })).rejects.toThrow(SkillsRefused);
  });
});

describe('pausing and stopping', () => {
  it('resumes the step each ladder was on, not the ones waiting for it', async () => {
    const { store } = await franki();
    await addEarCards(store, { ...add, starts: { chords: 1, notes: 0 } });
    await setSkillsPaused(store, EAR_DECK, true, NOW, 4);
    expect(live(store)).toEqual([]);
    await setSkillsPaused(store, EAR_DECK, false, NOW, 4);
    expect(live(store)).toEqual(['ear-chords-six-minor', 'ear-notes-triad']);
  });

  it('stops one step and starts it again', async () => {
    const { store } = await franki();
    await addEarCards(store, { ...add, starts: { chords: 1 } });
    const { id } = noteOf(store, 'ear-chords-six-minor');
    await setStepStopped(store, id, true, false, NOW, 4);
    expect(live(store)).toEqual([]);
    await setStepStopped(store, id, false, false, NOW, 4);
    expect(live(store)).toEqual(['ear-chords-six-minor']);
  });
});
