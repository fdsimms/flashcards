import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildExport } from '../../src/anki/collection';
import type { NoteStore } from '../../src/anki/noteService';
import { countOwnRescheduled, countRescheduled, loadPreset, PresetRefused, saveDeckOwn, savePreset, savePresetMore } from '../../src/anki/presetService';
import { studyDayKey } from '../../src/core/day';
import { MemoryRepo } from '../../src/db/repo';
import { importAnkiJson } from '../../src/import/ankiJson';
import { readCollectionRows } from '../support/ankiRows';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURE = join(__dirname, '..', 'fixtures', 'anki', 'collection.anki2');
const NOW = new Date(2026, 10, 11, 12);
const TRIVIA = '🧠 Trivia';
const LANGUAGES = '👅 Languages';
const THAI = '👅 Languages::🐘 ภาษาไทย';

async function franki(opts: { kept?: boolean } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'presetsvc-'));
  const kept = join(dir, 'collection.anki2');
  copyFileSync(FIXTURE, kept);
  const repo = new MemoryRepo();
  const data = importAnkiJson(buildExport(await readCollectionRows(kept)), { now: NOW });
  await repo.saveNoteTypes(data.noteTypes ?? []);
  await repo.applyAnkiCollection(data.notes, data.cards);
  if (data.deckParams?.size) await repo.saveDeckParams(data.deckParams);
  if (data.collectionSettings) await repo.saveCollectionSettings(data.collectionSettings);
  const store = Object.assign(repo, {
    keptCollection: async () => (opts.kept === false ? null : {}),
    lockAnki: <T,>(fn: () => Promise<T>) => fn(),
    ankiLockState: () => ({ runs: 0, held: false }),
    withSyncConnection: async <T,>(fn: (db: Awaited<ReturnType<typeof nodeSyncDb>>) => Promise<T>) => {
      const db = await nodeSyncDb(kept, { unicase: true });
      try { return await fn(db); } finally { db.close(); }
    },
  }) as NoteStore & MemoryRepo;
  return { store, kept };
}

const OPTIONS = { newPerDay: 15, reviewsPerDay: 150, learnSteps: [1, 10, 60], relearnSteps: [5], maxInterval: 365, desiredRetention: 0.85 };
const KEEP = { reschedule: false, refresh: async () => {} };

describe("a deck's Anki preset options", () => {
  it('lists every deck the preset applies to, and what each keeps for itself', async () => {
    const { store } = await franki();
    const v = await loadPreset(store, TRIVIA, NOW);
    expect(v.presetName).toBe('Default');
    expect(v.decks).toEqual([{ name: LANGUAGES, own: {} }, { name: TRIVIA, own: { newPerDay: 3 } }]);
    expect((await loadPreset(store, THAI, NOW)).decks.map((d) => d.name)).toEqual([THAI]);
  });

  it("marks a deck with a today-only limit for today, and not one set on another day", async () => {
    const { store } = await franki();
    const params = await store.listDeckParams();
    const today = studyDayKey(NOW, (await store.collectionSettings()).dayStartsAtHour);
    await store.saveDeckParams(new Map([
      [LANGUAGES, { ...params.get(LANGUAGES)!, newLimitToday: { limit: 40, day: today } }],
      [TRIVIA, { ...params.get(TRIVIA)!, reviewLimitToday: { limit: 40, day: '2026-11-01' } }],
    ]));
    const v = await loadPreset(store, TRIVIA, NOW);
    expect(v.decks.find((d) => d.name === LANGUAGES)!.own).toEqual({ newToday: true });
    expect(v.decks.find((d) => d.name === TRIVIA)!.own).toEqual({ newPerDay: 3 });
  });

  it("saves to the collection and to every deck of Franki's on the preset, a deck's own limit still winning", async () => {
    const { store } = await franki();
    const v = await loadPreset(store, TRIVIA, NOW);
    const thaiBefore = (await store.listDeckParams()).get(THAI)!;
    await savePreset(store, TRIVIA, v.presetId, OPTIONS, KEEP, NOW);
    expect((await loadPreset(store, TRIVIA, NOW)).options).toEqual(OPTIONS);
    const params = await store.listDeckParams();
    expect(params.get(LANGUAGES)).toMatchObject(OPTIONS);
    expect(params.get(TRIVIA)).toMatchObject({ ...OPTIONS, newPerDay: 3 });
    // Another preset's deck is untouched.
    expect(params.get(THAI)).toEqual(thaiBefore);
  });

  it('refuses a deck with no preset, a Franki with no Anki collection, and a preset that is no longer the deck\'s', async () => {
    const { store } = await franki();
    await expect(loadPreset(store, 'Nope', NOW)).rejects.toBeInstanceOf(PresetRefused);
    const none = await franki({ kept: false });
    await expect(loadPreset(none.store, TRIVIA, NOW)).rejects.toThrow('Anki collection');
    const thai = await loadPreset(store, THAI, NOW);
    await expect(savePreset(store, TRIVIA, thai.presetId, OPTIONS, KEEP, NOW)).rejects.toThrow('changed while you were editing');
    expect((await loadPreset(store, THAI, NOW)).options).toEqual(thai.options);
  });

  it('reschedules the review cards of the decks a new retention reaches, the number Save asked about', async () => {
    const { store, kept } = await franki();
    const thai = await loadPreset(store, THAI, NOW);
    // The Thai deck's two review cards: its learning card keeps its date.
    expect(await countRescheduled(store, THAI, thai.presetId)).toBe(2);
    let refreshed = 0;
    const result = await savePreset(store, THAI, thai.presetId, { ...thai.options, desiredRetention: 0.95 }, { reschedule: true, refresh: async () => { refreshed++; } }, NOW);
    expect(result.rescheduled).toBe(2);
    expect(refreshed).toBe(1);
    const db = await nodeSyncDb(kept, { unicase: true });
    expect((await db.all<{ n: number }>('SELECT COUNT() AS n FROM revlog WHERE type = 5'))[0].n).toBe(2);
    db.close();
  });

  it('writes the new retention into the cards, and moves none, when Save keeps their dates', async () => {
    const { store, kept } = await franki();
    const thai = await loadPreset(store, THAI, NOW);
    let refreshed = 0;
    const result = await savePreset(store, THAI, thai.presetId, { ...thai.options, desiredRetention: 0.95 }, { reschedule: false, refresh: async () => { refreshed++; } }, NOW);
    expect(result.rescheduled).toBe(0);
    expect(refreshed).toBe(1);
    const db = await nodeSyncDb(kept, { unicase: true });
    expect((await db.all<{ n: number }>('SELECT COUNT() AS n FROM revlog WHERE type = 5'))[0].n).toBe(0);
    expect((await db.all<{ data: string }>("SELECT data FROM cards WHERE type != 0 AND did = 1794408857990")).every((r) => JSON.parse(r.data).dr === 0.95)).toBe(true);
    db.close();
  });

  it('changes no card when the retention stays the same', async () => {
    const { store } = await franki();
    const thai = await loadPreset(store, THAI, NOW);
    let refreshed = 0;
    await savePreset(store, THAI, thai.presetId, { ...thai.options, newPerDay: 7 }, { reschedule: true, refresh: async () => { refreshed++; } }, NOW);
    expect(refreshed).toBe(0);
  });

  it("reschedules a card of Franki's own in a deck the change reaches", async () => {
    const { store } = await franki();
    const thai = await loadPreset(store, THAI, NOW);
    const anki = (await store.listCards()).find((c) => c.ankiId === '1794408858014')!;
    await store.saveCard({ ...anki, id: 'mine', ankiId: undefined, sched: { ...anki.sched, stability: 40, scheduledDays: 40 } });
    expect(await countRescheduled(store, THAI, thai.presetId)).toBe(3);
    const result = await savePreset(store, THAI, thai.presetId, { ...thai.options, desiredRetention: 0.95 }, { reschedule: true, refresh: async () => {} }, NOW);
    expect(result.rescheduled).toBe(3);
    const mine = (await store.listCards()).find((c) => c.id === 'mine')!;
    expect(mine.sched.scheduledDays).toBeLessThan(40);
  });
});

/** Franki's decks read from the kept collection again, as refreshFromKeptCollection does after a save. */
const rereadFrom = (store: MemoryRepo, kept: string) => async () => {
  const data = importAnkiJson(buildExport(await readCollectionRows(kept)), { now: NOW });
  if (data.deckParams?.size) await store.saveDeckParams(data.deckParams);
};

describe("a preset's other options and a deck's own limits", () => {
  it("saves the other groups' options to the collection, and every deck on the preset schedules by them", async () => {
    const { store, kept } = await franki();
    const v = await loadPreset(store, TRIVIA, NOW);
    await savePresetMore(store, TRIVIA, v.presetId, { buryReviews: true, leechThreshold: 5, leechAction: 1, reviewOrder: 11, easyDays: [1, 1, 1, 1, 1, 0.5, 0] }, rereadFrom(store, kept), NOW);
    const after = await loadPreset(store, TRIVIA, NOW);
    expect(after.more).toEqual({ ...v.more, buryReviews: true, leechThreshold: 5, leechAction: 1, reviewOrder: 11, easyDays: [1, 1, 1, 1, 1, 0.5, 0] });
    const params = await store.listDeckParams();
    for (const deck of [LANGUAGES, TRIVIA]) expect(params.get(deck)).toMatchObject({ bury: { reviews: true }, leech: { threshold: 5, suspend: false }, order: { reviewOrder: 11 } });
    // A preset that is no longer the deck's is refused, and left alone.
    const thai = await loadPreset(store, THAI, NOW);
    await expect(savePresetMore(store, TRIVIA, thai.presetId, { buryNew: true }, async () => {}, NOW)).rejects.toThrow('changed while you were editing');
    expect((await loadPreset(store, THAI, NOW)).more).toEqual(thai.more);
  });

  it("sets and takes off a deck's own limits and today-only limits, the other decks on its preset keeping theirs", async () => {
    const { store, kept } = await franki();
    const refresh = { reschedule: false, refresh: rereadFrom(store, kept) };
    await saveDeckOwn(store, TRIVIA, { reviewLimit: 50, newToday: 30 }, refresh, NOW);
    expect((await loadPreset(store, TRIVIA, NOW)).own).toEqual({ newLimit: 3, reviewLimit: 50, newToday: 30 });
    expect((await loadPreset(store, LANGUAGES, NOW)).own).toEqual({});
    expect((await store.listDeckParams()).get(TRIVIA)).toMatchObject({ reviewsPerDay: 50 });
    await saveDeckOwn(store, TRIVIA, { newLimit: null, reviewLimit: null, newToday: null }, refresh, NOW);
    expect((await loadPreset(store, TRIVIA, NOW)).own).toEqual({});
    await expect(saveDeckOwn(store, 'Nope', { newLimit: 1 }, refresh, NOW)).rejects.toThrow('Sync with your Anki server');
    const none = await franki({ kept: false });
    await expect(saveDeckOwn(none.store, TRIVIA, { newLimit: 1 }, refresh, NOW)).rejects.toThrow('Anki collection');
  });

  it("reschedules a deck's cards for its own retention, the number Save asked about, and puts the preset's back when it's taken off", async () => {
    const { store, kept } = await franki();
    const opts = { reschedule: true, refresh: rereadFrom(store, kept) };
    const counted = await countOwnRescheduled(store, THAI);
    expect(counted).toBe(2);
    expect((await saveDeckOwn(store, THAI, { desiredRetention: 0.8 }, opts, NOW)).rescheduled).toBe(counted);
    expect((await loadPreset(store, THAI, NOW)).own).toEqual({ desiredRetention: expect.closeTo(0.8, 5) });
    expect((await store.listDeckParams()).get(THAI)!.desiredRetention).toBeCloseTo(0.8, 5);
    const dr = async () => (await store.withSyncConnection((db) => db.all<{ data: string }>('SELECT data FROM cards WHERE did = 1794408857990 AND type != 0'))).map((r) => JSON.parse(r.data).dr);
    expect(await dr()).toEqual([0.8, 0.8, 0.8]);
    // Taken off, keeping dates: the cards take the preset's retention again, and none moves.
    const preset = (await loadPreset(store, THAI, NOW)).options.desiredRetention;
    expect((await saveDeckOwn(store, THAI, { desiredRetention: null }, { ...opts, reschedule: false }, NOW)).rescheduled).toBe(0);
    expect((await loadPreset(store, THAI, NOW)).own).toEqual({});
    expect(await dr()).toEqual([preset, preset, preset]);
  });
});
