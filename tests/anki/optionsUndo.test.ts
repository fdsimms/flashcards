import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { redoChange, undoChange } from '../../src/anki/changeUndo';
import { buildExport } from '../../src/anki/collection';
import type { NoteStore } from '../../src/anki/noteService';
import { choosePresetRecorded, emptyFilteredDeckRecorded, newPresetRecorded, raiseReviewLimitRecorded, raiseSubdeckLimitsRecorded, rebuildFilteredDeckRecorded, renamePresetRecorded, runCustomStudyRecorded, saveCollectionPrefsRecorded, saveDeckOwnRecorded, saveFilteredDeckRecorded, savePresetMoreRecorded, savePresetRecorded, useForSubdecksRecorded } from '../../src/anki/optionsUndo';
import { countChooseReschedule, countRemoveReschedule, loadPresets, removePreset } from '../../src/anki/presetsService';
import { loadPreset, saveDeckNewLimit } from '../../src/anki/presetService';
import { newFilteredDeck } from '../../src/core/filteredDeck';
import { MemoryRepo } from '../../src/db/repo';
import { importAnkiJson } from '../../src/import/ankiJson';
import { reconcileIds } from '../../src/import/reconcile';
import { readCollectionRows } from '../support/ankiRows';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURE = join(__dirname, '..', 'fixtures', 'anki', 'collection.anki2');
const NOW = new Date(2026, 10, 11, 12);
const LATER = new Date(2026, 10, 11, 12, 5);
const THAI = '👅 Languages::🐘 ภาษาไทย';

async function franki() {
  const dir = mkdtempSync(join(tmpdir(), 'optionsundo-'));
  const kept = join(dir, 'collection.anki2');
  copyFileSync(FIXTURE, kept);
  const repo = new MemoryRepo();
  // What the app's refresh does after these: Franki reads its decks from the collection again.
  const readIn = async () => {
    const data = reconcileIds(importAnkiJson(buildExport(await readCollectionRows(kept)), { now: NOW }), await repo.listNotes(), await repo.listCards());
    await repo.saveNoteTypes(data.noteTypes ?? []);
    await repo.applyAnkiCollection(data.notes, data.cards);
    if (data.deckParams?.size) await repo.saveDeckParams(data.deckParams);
    if (data.collectionSettings) await repo.saveCollectionSettings(data.collectionSettings);
  };
  await readIn();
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
  /** The whole collection but `col`, and Franki's cards, deck settings and collection settings. */
  const dump = async () => ({
    ...(await withDb(async (db) => {
      const out: Record<string, string[]> = {};
      for (const t of ['notes', 'cards', 'revlog', 'graves', 'decks', 'deck_config', 'config', 'tags']) {
        out[t] = sorted((await db.all<Record<string, unknown>>(`SELECT * FROM ${t}`)).map((r) => JSON.stringify(r, (_k, v) => (v instanceof Uint8Array ? [...v] : v))));
      }
      return out;
    })),
    frankiCards: sorted([...store.cards.values()]),
    frankiParams: sorted([...store.deckParams]),
    frankiSettings: [JSON.stringify(store.collectionSettingsValue)],
  });
  const run = (sql: string, ...args: (string | number)[]) => withDb((db) => db.run(sql, ...args));
  return { store, readIn, dump, run };
}

/** Undo puts back exactly what was there, and Redo exactly what the change left. */
async function roundTrip(store: NoteStore, dump: () => Promise<unknown>, change: Parameters<typeof undoChange>[1], before: unknown) {
  const after = await dump();
  expect(after).not.toEqual(before);
  expect(await undoChange(store, change, LATER)).toBe(true);
  expect(await dump()).toEqual(before);
  expect(await redoChange(store, change, LATER)).toBe(true);
  expect(await dump()).toEqual(after);
}

describe('Undo for Anki options, Scheduling and filtered decks', () => {
  it('takes back a new retention, with the cards it rescheduled and their review log rows', async () => {
    const { store, readIn, dump } = await franki();
    const thai = await loadPreset(store, THAI, NOW);
    const before = await dump();
    const { result, change } = await savePresetRecorded(store, THAI, thai.presetId, { ...thai.options, desiredRetention: 0.95, newPerDay: 7 }, { reschedule: true, refresh: readIn }, NOW);
    expect(result.rescheduled).toBe(2);
    expect(change!.summary).toBe('Saved the options and rescheduled 2 cards.');
    expect(change!.anki!.after.revlog).toHaveLength(2);
    await roundTrip(store, dump, change!, before);
  });

  it("takes back one of Anki options' other groups, and a deck's own limits", async () => {
    const { store, readIn, dump } = await franki();
    const thai = await loadPreset(store, THAI, NOW);
    const before = await dump();
    const more = await savePresetMoreRecorded(store, THAI, thai.presetId, { buryNew: !thai.more.buryNew, leechThreshold: 4 }, 'burying options', readIn, NOW);
    expect(more.change!.summary).toBe('Saved the burying options.');
    await roundTrip(store, dump, more.change!, before);
    const beforeOwn = await dump();
    const own = await saveDeckOwnRecorded(store, THAI, { reviewLimit: 40, newToday: 12, desiredRetention: 0.8 }, { reschedule: true, refresh: readIn }, NOW);
    expect(own.result.rescheduled).toBe(2);
    expect(own.change!.summary).toBe(`Saved ${THAI}'s own settings and rescheduled 2 cards.`);
    await roundTrip(store, dump, own.change!, beforeOwn);
  });

  it("takes back a review limit raised for a goal, with the new card limit the goal set after it", async () => {
    const { store, readIn, dump } = await franki();
    const settings = async () => (await store.listDeckSettings()).get(THAI);
    await store.saveDeckSettings(THAI, { dailyGoal: 60, goalUnit: 'minutes' });
    await saveDeckNewLimit(store, THAI, 71, NOW);
    const before = await dump();
    // The tuning, after the raise: the deck's own new card limit in Anki, and its result in Franki's settings.
    const retune = async () => {
      expect((await store.listDeckParams()).get(THAI)!.reviewsPerDay).toBe(450);
      await saveDeckNewLimit(store, THAI, 43, NOW);
      await store.saveDeckSettings(THAI, { ...(await settings()), newPerDay: 43 });
    };
    const { change, problem } = await raiseReviewLimitRecorded(store, THAI, 'anki', 450, { refresh: readIn, retune }, NOW);
    expect(problem).toBeUndefined();
    expect(change!.summary).toBe(`Raised ${THAI}'s review limit to 450.`);
    expect((await store.listDeckParams()).get(THAI)).toMatchObject({ reviewsPerDay: 450, newPerDay: 43 });
    await roundTrip(store, dump, change!, before);
    expect(await undoChange(store, change!, LATER)).toBe(true);
    expect((await settings())!.newPerDay).toBeUndefined();
  });

  it('keeps the raise on Undo when the goal could not be worked out after it', async () => {
    const { store, readIn, dump } = await franki();
    const before = await dump();
    const failed = new Error('no forecast');
    const { change, problem } = await raiseReviewLimitRecorded(store, THAI, 'anki', 450, { refresh: readIn, retune: () => Promise.reject(failed) }, NOW);
    expect(problem).toBe(failed);
    await roundTrip(store, dump, change!, before);
  });

  it("raises a deck's own limit from Deck options when it has no preset", async () => {
    const store = Object.assign(new MemoryRepo(), {
      keptCollection: async () => null,
      lockAnki: <T,>(fn: () => Promise<T>) => fn(),
      ankiLockState: () => ({ runs: 0, held: false }),
      withSyncConnection: () => Promise.reject(new Error('no collection')),
    }) as unknown as NoteStore & MemoryRepo;
    await store.saveDeckSettings('Trivia', { dailyGoal: 300 });
    const { change } = await raiseReviewLimitRecorded(store, 'Trivia', 'own', 300, { refresh: async () => undefined, retune: async () => undefined }, NOW);
    expect((await store.listDeckSettings()).get('Trivia')).toEqual({ dailyGoal: 300, reviewsPerDay: 300 });
    expect(await undoChange(store, change!, LATER)).toBe(true);
    expect((await store.listDeckSettings()).get('Trivia')).toEqual({ dailyGoal: 300 });
  });

  it("raises the limits of a goal deck's subdecks, each for that deck only, and takes them back with the retune", async () => {
    const { store, readIn, dump } = await franki();
    const LANGUAGES = '👅 Languages';
    await saveDeckNewLimit(store, LANGUAGES, 71, NOW);
    const before = await dump();
    const retune = () => saveDeckNewLimit(store, LANGUAGES, 43, NOW);
    const { change, problem } = await raiseSubdeckLimitsRecorded(store, LANGUAGES, [{ deck: THAI, target: 'anki' }], 90, 'subdeck limits', { retune }, NOW);
    expect(problem).toBeUndefined();
    expect(change!.summary).toBe(`Raised ${LANGUAGES}'s subdeck limits to 90 new cards a day.`);
    // Read in again from the collection, so it's what Anki has and not only Franki's copy.
    await readIn();
    const params = await store.listDeckParams();
    expect(params.get(THAI)!.newPerDay).toBe(90);
    expect(params.get(LANGUAGES)!.newPerDay).toBe(43);
    await roundTrip(store, dump, change!, before);
  });

  it('takes back a change to the scheduling settings', async () => {
    const { store, dump } = await franki();
    const before = await dump();
    const { change } = await saveCollectionPrefsRecorded(store, { dayStartsAtHour: 6, learnAheadMinutes: 40 }, NOW);
    expect(change!.summary).toBe('Saved the scheduling settings.');
    await roundTrip(store, dump, change!, before);
  });

  it('takes back building a filtered deck, the deck itself included, then a rebuild and an empty', async () => {
    const { store, readIn, dump } = await franki();
    const start = await dump();
    const built = await saveFilteredDeckRecorded(store, undefined, { ...newFilteredDeck('is:new'), name: 'New words' }, readIn, NOW);
    expect(built.change!.summary).toBe('Built New words with 5 cards.');
    await roundTrip(store, dump, built.change!, start);

    const full = await dump();
    const emptied = await emptyFilteredDeckRecorded(store, 'New words', readIn, NOW);
    expect(emptied.change!.summary).toBe('Emptied New words: 5 cards went back to their own decks.');
    await roundTrip(store, dump, emptied.change!, full);

    // Emptied again by the redo: a rebuild puts the cards back in, and its undo takes them out again.
    const empty = await dump();
    const rebuilt = await rebuildFilteredDeckRecorded(store, 'New words', readIn, NOW);
    await roundTrip(store, dump, rebuilt.change!, empty);
  });

  it("keeps to the rows a filtered deck changed: an answer to a card it didn't take doesn't stop Undo", async () => {
    const { store, readIn, run } = await franki();
    const { change } = await saveFilteredDeckRecorded(store, undefined, { ...newFilteredDeck('is:new'), name: 'New words' }, readIn, NOW);
    expect(Object.keys(change!.anki!.after.cards ?? [])).toHaveLength(5);
    // A review card, which `is:new` didn't gather, answered since.
    await run('UPDATE cards SET reps = reps + 1, usn = -1 WHERE id = 1794408858014');
    expect(await undoChange(store, change!, LATER)).toBe(true);
    expect((await store.listCards()).filter((c) => c.filteredDeck === 'New words')).toHaveLength(0);
  });

  it("takes back Custom Study: a raised limit, and cards gathered into its session deck", async () => {
    const { store, readIn, dump } = await franki();
    const start = await dump();
    const raised = await runCustomStudyRecorded(store, '🧠 Trivia', { kind: 'moreNew', count: 10 }, readIn, NOW);
    expect(raised.change!.summary).toBe("Raised today's new card limit for 🧠 Trivia.");
    await roundTrip(store, dump, raised.change!, start);

    const before = await dump();
    const gathered = await runCustomStudyRecorded(store, '🧠 Trivia', { kind: 'previewNew', days: 365 }, readIn, NOW);
    expect(gathered.result.kind).toBe('deck');
    await roundTrip(store, dump, gathered.change!, before);
  });
});

describe('Undo for presets', () => {
  const LANGUAGES = '👅 Languages';
  const TRIVIA = '🧠 Trivia';
  const THAI_PRESET = 1794408857993;

  it('takes back moving a deck to another preset, with the cards its retention rescheduled', async () => {
    const { store, readIn, dump } = await franki();
    const before = await dump();
    const counted = await countChooseReschedule(store, TRIVIA, THAI_PRESET);
    const { result, change } = await choosePresetRecorded(store, TRIVIA, THAI_PRESET, 'Thai preset', { reschedule: true, refresh: readIn }, NOW);
    expect(result.rescheduled).toBe(counted);
    expect((await loadPresets(store, TRIVIA)).current).toBe(THAI_PRESET);
    expect((await store.listDeckParams()).get(TRIVIA)!.presetId).toBe(THAI_PRESET);
    await roundTrip(store, dump, change!, before);
  });

  it('takes back a new preset, the preset itself included, and a rename and a use for subdecks', async () => {
    const { store, readIn, dump } = await franki();
    const before = await dump();
    const made = await newPresetRecorded(store, TRIVIA, ' Trivia ', null, { reschedule: false, refresh: readIn }, NOW);
    const view = await loadPresets(store, TRIVIA);
    expect(view.presets.find((p) => p.id === view.current)).toMatchObject({ name: 'Trivia', decks: [TRIVIA] });
    await roundTrip(store, dump, made.change!, before);
    const beforeRename = await dump();
    const renamed = await renamePresetRecorded(store, THAI_PRESET, 'Thai', readIn, NOW);
    await roundTrip(store, dump, renamed.change!, beforeRename);
    const beforeSubdecks = await dump();
    const sub = await useForSubdecksRecorded(store, LANGUAGES, { reschedule: false, refresh: readIn }, NOW);
    expect(sub.result.decks).toBe(1);
    expect((await loadPresets(store, THAI)).current).toBe(1);
    await roundTrip(store, dump, sub.change!, beforeSubdecks);
  });

  it('refuses a name that is empty or taken, and removing Default', async () => {
    const { store, readIn } = await franki();
    await expect(newPresetRecorded(store, TRIVIA, '  ', null, { reschedule: false, refresh: readIn }, NOW)).rejects.toThrow('Enter a name');
    await expect(newPresetRecorded(store, TRIVIA, 'thai PRESET', null, { reschedule: false, refresh: readIn }, NOW)).rejects.toThrow('A preset called "Thai preset" already exists.');
    await expect(renamePresetRecorded(store, THAI_PRESET, 'default', readIn, NOW)).rejects.toThrow('already exists');
    await expect(removePreset(store, 1, { reschedule: false, refresh: readIn }, NOW)).rejects.toThrow("can't be removed");
  });

  it('removes a preset, its decks moving to Default, rescheduling the number it said', async () => {
    const { store, readIn } = await franki();
    const counted = await countRemoveReschedule(store, THAI_PRESET);
    expect((await removePreset(store, THAI_PRESET, { reschedule: true, refresh: readIn }, NOW)).rescheduled).toBe(counted);
    expect((await loadPresets(store, THAI)).presets.map((p) => p.id)).toEqual([1]);
    expect((await store.listDeckParams()).get(THAI)!.presetId).toBe(1);
  });
});
