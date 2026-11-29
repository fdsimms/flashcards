import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readDeckConfig, readDeckKind } from '../../src/anki/collection';
import { decodeMessage, uint } from '../../src/anki/protobuf';
import { readAnkiDeckNewLimit, readAnkiPreset, setAnkiDeckNewLimit, setAnkiDeckOwn, setAnkiPresetMore, setAnkiPresetOptions } from '../../src/anki/presetWrites';
import { deckConfigJson } from '../../src/anki/sync/deckConfigRow';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURE = join(__dirname, '..', 'fixtures', 'anki', 'collection.anki2');
const NOW = new Date(2026, 10, 11, 12);

async function kept() {
  const dir = mkdtempSync(join(tmpdir(), 'preset-'));
  copyFileSync(FIXTURE, join(dir, 'collection.anki2'));
  const db = await nodeSyncDb(join(dir, 'collection.anki2'), { unicase: true });
  await db.run('UPDATE deck_config SET usn = 0');
  return db;
}
const preset = async (db: Awaited<ReturnType<typeof kept>>) =>
  (await db.first<{ id: number; config: Uint8Array; mtime_secs: number; usn: number }>('SELECT id, config, mtime_secs, usn FROM deck_config ORDER BY id LIMIT 1'))!;

describe("a preset's new card order (Display order) in the kept collection", () => {
  it('sets the order, marks the preset unsent and the collection modified, and keeps every other setting', async () => {
    const db = await kept();
    const before = await preset(db);
    expect(await setAnkiPresetMore(db, before.id, { newMix: 1 }, NOW)).toBe(true);
    const after = await preset(db);
    expect(readDeckConfig(after.config)).toEqual({ ...readDeckConfig(before.config), newMix: 1 });
    expect(after).toMatchObject({ usn: -1, mtime_secs: Math.floor(NOW.getTime() / 1000) });
    expect((await db.first<{ mod: number }>('SELECT mod FROM col'))!.mod).toBe(NOW.getTime());
    db.close();
  });

  it('writes the mix back to Anki\'s default (field left out) and keeps other fields exactly as they were', async () => {
    const db = await kept();
    const { id, config } = await preset(db);
    await setAnkiPresetMore(db, id, { newMix: 2 }, NOW);
    await setAnkiPresetMore(db, id, { newMix: 0 }, NOW);
    const msg = decodeMessage((await preset(db)).config);
    expect(uint(msg, 30)).toBeUndefined();
    // Every field other than the order is as Anki wrote it, in the same order.
    const fields = (b: Uint8Array) => [...decodeMessage(b)].filter(([n]) => n !== 30).map(([n, f]) => [n, f.map((x) => String(x.value))]);
    expect(fields((await preset(db)).config)).toEqual(fields(config));
    db.close();
  });

  it('changes nothing when the order is already set', async () => {
    const db = await kept();
    const { id } = await preset(db);
    expect(await setAnkiPresetMore(db, id, { newMix: 0 }, NOW)).toBe(true);
    expect(await preset(db)).toMatchObject({ usn: 0 });
    db.close();
  });

  it('is false for a preset Anki does not have', async () => {
    const db = await kept();
    expect(await setAnkiPresetMore(db, 12345, { newMix: 1 }, NOW)).toBe(false);
    db.close();
  });
});

describe("a preset's limits, steps, maximum interval and retention in the kept collection", () => {
  const THAI = 1794408857993;

  it('reads the options and every deck on the preset, with the values a deck keeps for itself', async () => {
    const db = await kept();
    const def = (await readAnkiPreset(db, 1))!;
    expect(def.name).toBe('Default');
    expect(def.options).toMatchObject({ learnSteps: [1, 10], relearnSteps: [10], maxInterval: 36500, desiredRetention: 0.9 });
    expect(def.decks.map((d) => d.name)).toEqual(['👅 Languages', '🧠 Trivia']);
    expect(def.decks.find((d) => d.name === '🧠 Trivia')!.own).toEqual({ newPerDay: 3 });
    expect((await readAnkiPreset(db, THAI))!.decks.map((d) => d.name)).toEqual(['👅 Languages::🐘 ภาษาไทย']);
    expect(await readAnkiPreset(db, 12345)).toBeNull();
    db.close();
  });

  it('writes what changed as Anki keeps it, marks the preset unsent, and keeps every other setting', async () => {
    const db = await kept();
    const before = await preset(db);
    const options = { newPerDay: 15, reviewsPerDay: 150, learnSteps: [1, 10, 60], relearnSteps: [], maxInterval: 365, desiredRetention: 0.85 };
    expect(await setAnkiPresetOptions(db, before.id, options, NOW)).toBe(true);
    const after = await preset(db);
    expect(readDeckConfig(after.config)).toEqual({ ...readDeckConfig(before.config), ...options });
    expect(after).toMatchObject({ usn: -1, mtime_secs: Math.floor(NOW.getTime() / 1000) });
    expect((await readAnkiPreset(db, before.id))!.options).toEqual(options);
    // What sync sends (Anki's own JSON) carries the new values.
    const json = deckConfigJson({ id: after.id, name: 'Default', mtime: after.mtime_secs, usn: -1, config: after.config });
    expect(json).toMatchObject({ new: { perDay: 15, delays: [1, 10, 60] }, rev: { perDay: 150, maxIvl: 365 }, lapse: { delays: [] } });
    expect(json.desiredRetention).toBeCloseTo(0.85, 5);
    // Fields Franki didn't change are as Anki wrote them, in the same order.
    const changed = new Set([1, 2, 9, 10, 16, 37]);
    const fields = (b: Uint8Array) => [...decodeMessage(b)].filter(([n]) => !changed.has(n)).map(([n, f]) => [n, f.map((x) => String(x.value))]);
    expect(fields(after.config)).toEqual(fields(before.config));
    db.close();
  });

  it('changes nothing when the options are already set, and is false for a preset Anki does not have', async () => {
    const db = await kept();
    const { id } = await preset(db);
    expect(await setAnkiPresetOptions(db, id, (await readAnkiPreset(db, id))!.options, NOW)).toBe(true);
    expect(await preset(db)).toMatchObject({ usn: 0 });
    expect(await setAnkiPresetOptions(db, 12345, (await readAnkiPreset(db, id))!.options, NOW)).toBe(false);
    db.close();
  });
});

describe("a deck's own daily new card limit in the kept collection", () => {
  const deckRow = async (db: Awaited<ReturnType<typeof kept>>, name: string) =>
    (await db.all<{ id: number; name: string; kind: Uint8Array; usn: number; mtime_secs: number }>('SELECT id, name, kind, usn, mtime_secs FROM decks NOT INDEXED')).find((d) => d.name === name.split('::').join('\x1f'))!;

  it('sets the deck’s own limit, leaves its preset and the other decks on it alone, and marks the deck unsent', async () => {
    const db = await kept();
    await db.run('UPDATE decks SET usn = 0');
    const before = await deckRow(db, '👅 Languages');
    const presetBefore = await preset(db);
    expect(await setAnkiDeckNewLimit(db, '👅 Languages', 6, NOW)).toBe(true);
    const def = (await readAnkiPreset(db, 1))!;
    expect(def.decks.find((d) => d.name === '👅 Languages')!.own).toEqual({ newPerDay: 6 });
    expect(def.decks.find((d) => d.name === '🧠 Trivia')!.own).toEqual({ newPerDay: 3 });
    expect(await preset(db)).toEqual(presetBefore);
    const after = await deckRow(db, '👅 Languages');
    expect(after).toMatchObject({ usn: -1, mtime_secs: Math.floor(NOW.getTime() / 1000) });
    expect(readDeckKind(after.kind)).toEqual({ ...readDeckKind(before.kind), newLimit: 6 });
    expect((await db.first<{ mod: number }>('SELECT mod FROM col'))!.mod).toBe(NOW.getTime());
    db.close();
  });

  it('writes 0 as no new cards rather than leaving the limit out, and changes nothing when it is already set', async () => {
    const db = await kept();
    expect(await setAnkiDeckNewLimit(db, '🧠 Trivia', 0, NOW)).toBe(true);
    expect(readDeckKind((await deckRow(db, '🧠 Trivia')).kind)?.newLimit).toBe(0);
    await db.run('UPDATE decks SET usn = 0');
    expect(await setAnkiDeckNewLimit(db, '🧠 Trivia', 0, new Date(2026, 10, 12, 12))).toBe(true);
    expect((await deckRow(db, '🧠 Trivia')).usn).toBe(0);
    db.close();
  });

  it('is false for a deck Anki does not have', async () => {
    const db = await kept();
    expect(await setAnkiDeckNewLimit(db, 'Nope', 5, NOW)).toBe(false);
    db.close();
  });

  it('takes the limit off with null, so the deck follows its preset again, and reads it back', async () => {
    const db = await kept();
    expect(await readAnkiDeckNewLimit(db, '🧠 Trivia')).toBe(3);
    expect(await setAnkiDeckNewLimit(db, '🧠 Trivia', null, NOW)).toBe(true);
    expect(readDeckKind((await deckRow(db, '🧠 Trivia')).kind)?.newLimit).toBeUndefined();
    expect((await readAnkiPreset(db, 1))!.decks.find((d) => d.name === '🧠 Trivia')!.own).toEqual({});
    expect(await readAnkiDeckNewLimit(db, '🧠 Trivia')).toBeNull();
    expect(await readAnkiDeckNewLimit(db, 'Nope')).toBeUndefined();
    db.close();
  });
});

describe("a preset's other options in the kept collection", () => {
  it('writes each group as Anki keeps it, inverted ones the right way round, and keeps every other setting', async () => {
    const db = await kept();
    const before = await preset(db);
    const was = (await readAnkiPreset(db, before.id))!.more;
    const change = {
      buryNew: !was.buryNew, buryReviews: true, buryInterdayLearning: false, leechThreshold: 5, leechAction: 1,
      easyDays: [1, 1, 1, 1, 1, 0.5, 0], autoplay: false, replayQuestion: false, maxAnswerSecs: 90, showTimer: true, stopTimerOnAnswer: true,
      questionSecs: 4.5, answerSecs: 3, questionAction: 1, answerAction: 2, waitForAudio: false,
      newGatherPriority: 3, newSortOrder: 2, newMix: 1, interdayLearningMix: 2, reviewOrder: 11,
    };
    expect(await setAnkiPresetMore(db, before.id, change, NOW)).toBe(true);
    const after = await preset(db);
    expect((await readAnkiPreset(db, before.id))!.more).toEqual(change);
    expect(after).toMatchObject({ usn: -1, mtime_secs: Math.floor(NOW.getTime() / 1000) });
    // Sync sends them under Anki's own JSON keys.
    const json = deckConfigJson({ id: after.id, name: 'Default', mtime: after.mtime_secs, usn: -1, config: after.config });
    expect(json).toMatchObject({ autoplay: false, replayq: false, maxTaken: 90, timer: 1, lapse: { leechFails: 5, leechAction: 1 }, reviewOrder: 11, waitForAudio: false });
    // The schedule's own settings (weights, steps, limits) are as Anki wrote them.
    expect(readDeckConfig(after.config)).toMatchObject({ weights: readDeckConfig(before.config).weights, learnSteps: readDeckConfig(before.config).learnSteps, newPerDay: readDeckConfig(before.config).newPerDay });
    // Back to Anki's defaults: left out of the message, as Anki leaves them.
    await setAnkiPresetMore(db, before.id, { autoplay: true, replayQuestion: true, showTimer: false, leechAction: 0 }, NOW);
    const back = decodeMessage((await preset(db)).config);
    for (const field of [23, 26, 25, 21]) expect(back.has(field), `field ${field}`).toBe(false);
    db.close();
  });
});

describe("a deck's own values in the kept collection", () => {
  it('sets and takes off its own limits and today-only limits, and leaves the rest of the deck alone', async () => {
    const db = await kept();
    const row = async () => (await db.all<{ name: string; kind: Uint8Array }>('SELECT name, kind FROM decks NOT INDEXED')).find((d) => d.name === '🧠 Trivia')!;
    const before = readDeckKind((await row()).kind)!;
    expect(await setAnkiDeckOwn(db, '🧠 Trivia', { newLimit: 0, reviewLimit: 50, newToday: 30, reviewToday: 100 }, 1000, NOW)).toBe(true);
    expect(readDeckKind((await row()).kind)).toEqual({
      ...before, newLimit: 0, reviewLimit: 50,
      newLimitToday: { limit: 30, today: 1000 }, reviewLimitToday: { limit: 100, today: 1000 },
    });
    // Taken off, each is gone (Trivia had a new card limit of 3 of its own before), and its preset's applies again.
    await setAnkiDeckOwn(db, '🧠 Trivia', { newLimit: null, reviewLimit: null, newToday: null, reviewToday: null }, 1000, NOW);
    expect(readDeckKind((await row()).kind)).toEqual({ ...before, newLimit: undefined, reviewLimit: undefined, newLimitToday: undefined, reviewLimitToday: undefined });
    expect(await setAnkiDeckOwn(db, 'No such deck', { newLimit: 1 }, 1000, NOW)).toBe(false);
    db.close();
  });
});

describe('new steps for a preset with cards partway through them', () => {
  it("keeps each learning card at the step it had reached, as Anki's deck options do", async () => {
    const db = await kept();
    const THAI = 1794408857993;
    const LEARNING = 1794408858016;
    await db.run('UPDATE cards SET left = 1 WHERE id = ?', LEARNING);
    let adjusted = -1;
    const options = { ...(await readAnkiPreset(db, THAI))!.options, learnSteps: [1, 5, 10, 30] };
    expect(await setAnkiPresetOptions(db, THAI, options, NOW, { onStepsAdjusted: (n) => { adjusted = n; } })).toBe(true);
    // What Anki writes for the same change (preset-vectors.json's first case): three steps left.
    expect(adjusted).toBe(1);
    expect(await db.first('SELECT left, usn FROM cards WHERE id = ?', LEARNING)).toEqual({ left: 3, usn: -1 });
    db.close();
  });
});
