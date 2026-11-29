import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildExport, collectionSettings, readDeckConfig, readDeckKind, readFilteredDeck } from '../../src/anki/collection';
import { importAnkiJson } from '../../src/import/ankiJson';
import { readCollectionRows } from '../support/ankiRows';
import { NOW } from '../support/fixtures';

/** A real collection written by Anki itself (tests/fixtures/anki/make-collection.py builds it). */
const FIXTURE = join(__dirname, '..', 'fixtures', 'anki', 'collection.anki2');
const THAI = '👅 Languages::🐘 ภาษาไทย';
const hex = (s: string) => Uint8Array.from(s.match(/../g)!.map((b) => parseInt(b, 16)));

describe('reading a collection', () => {
  it('reads a deck kind blob Anki wrote', () => {
    expect(readDeckKind(hex('0A0408013803'))).toEqual({ configId: 1, newLimit: 3, reviewLimit: undefined, desiredRetention: undefined });
    expect(readDeckKind(hex('12260801'))).toBeUndefined(); // filtered
  });

  it("reads a preset's burying options", () => {
    // Anki's own encoding (deck_config_pb2) of new 7, reviews 70, bury new and interday learning.
    expect(readDeckConfig(hex('48075046D80101E80101'))).toMatchObject({
      newPerDay: 7, reviewsPerDay: 70, buryNew: true, buryReviews: false, buryInterdayLearning: true,
    });
  });

  it("reads a preset's steps, leech and order options, a deck's today-only limit, and a filtered deck", () => {
    // Each encoded by Anki itself (deck_config_pb2 / decks_pb2).
    expect(readDeckConfig(hex('0A0C0000803F000020410000B444120400002041A80101B00108F00102F80101800203880207900201'))).toMatchObject({
      learnSteps: [1, 10, 1440], relearnSteps: [10], leechAction: 1, leechThreshold: 8,
      newMix: 2, interdayLearningMix: 1, newSortOrder: 3, reviewOrder: 7, newGatherPriority: 1,
    });
    expect(readDeckKind(hex('0A0B080530324A05081E10AC06'))).toMatchObject({ configId: 5, reviewLimit: 50, newLimitToday: { limit: 30, today: 812 } });
    expect(readFilteredDeck(hex('120C120A0A0669733A647565100A'))).toMatchObject({ reschedule: false });
    expect(readFilteredDeck(hex('120528D804383C'))).toEqual({ reschedule: false, previewSecs: { again: 60, hard: 600, good: 0 } });
    expect(readFilteredDeck(hex('0A0408013803'))).toBeUndefined();
  });

  it("reads the collection's day start, learn-ahead and v3 options, with Anki's defaults when missing", () => {
    const val = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
    expect(collectionSettings([
      { key: 'rollover', val: val(2) }, { key: 'collapseTime', val: val(600) },
      { key: 'newCardsIgnoreReviewLimit', val: val(true) }, { key: 'applyAllParentLimits', val: val(true) },
      { key: 'loadBalancerEnabled', val: val(false) }, { key: 'estTimes', val: val(false) }, { key: 'dueCounts', val: val(false) },
      // Anki's Rename flag; a key out of range or a name that isn't text is left out.
      { key: 'flagLabels', val: val({ 1: 'Hard words', 9: 'x', 3: 5 }) },
    ])).toEqual({
      dayStartsAtHour: 2, learnAheadMinutes: 10, newCardsIgnoreReviewLimit: true, applyAllParentLimits: true, loadBalancer: false,
      showIntervals: false, showRemaining: false, flagLabels: { 1: 'Hard words' },
    });
    expect(collectionSettings(undefined)).toEqual({ dayStartsAtHour: 4, learnAheadMinutes: 20, newCardsIgnoreReviewLimit: false, applyAllParentLimits: false, loadBalancer: true, showIntervals: true, showRemaining: true });
    // Auto Advance: 5 s on the question (a float, field 41), Show reminder (36), Answer Good (43), Wait for audio (44).
    expect(readDeckConfig(hex('CD020000A040D80202E00201A00201')).autoAdvance).toEqual({ questionSecs: 5, answerSecs: 0, questionAction: 1, answerAction: 2, waitForAudio: true });
    // A deck's description (Deck.Normal field 4), which its overview shows.
    expect(readDeckKind(hex('0A06080122024869'))?.description).toBe('Hi');
    expect(readDeckKind(hex('0A020801'))?.description).toBeUndefined();
    // "Skip question when replaying answer" (field 26): off unless set, so replaying an answer plays the question first.
    expect(readDeckConfig(hex('B80100')).replayQuestion).toBe(true);
    expect(readDeckConfig(hex('D00101')).replayQuestion).toBe(false);
    // Easy days, Monday to Sunday, as Anki encodes them.
    expect(readDeckConfig(hex('221C0000803F0000803F0000803F0000803F0000803F0000003F00000000')).easyDays).toEqual([1, 1, 1, 1, 1, 0.5, 0]);
  });

  it("reads a preset's autoplay and maximum answer seconds, with Anki's defaults when missing", () => {
    // Anki's own encoding of "Don't play audio automatically" on and a 45 second maximum answer time.
    expect(readDeckConfig(hex('B80101C0012D'))).toMatchObject({ autoplay: false, maxAnswerSecs: 45 });
    expect(readDeckConfig(hex('48075046'))).toMatchObject({ autoplay: true, maxAnswerSecs: 60 });
  });

  it("reads a preset's Show answer timer and Stop timer on answer, off when missing", () => {
    // Fields 25 and 38 set, as Anki encodes them.
    expect(readDeckConfig(hex('C80101B00201'))).toMatchObject({ showTimer: true, stopTimerOnAnswer: true });
    expect(readDeckConfig(hex('48075046'))).toMatchObject({ showTimer: false, stopTimerOnAnswer: false });
  });

  it("reads the collection's session time limit, in seconds, and leaves it out when off", () => {
    const val = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
    expect(collectionSettings([{ key: 'timeLim', val: val(900) }]).timeLimitSecs).toBe(900);
    expect(collectionSettings([{ key: 'timeLim', val: val(0) }])).not.toHaveProperty('timeLimitSecs');
  });

  it("imports each card's own deck, filtered deck, new-card position and learning step", async () => {
    const rows = await readCollectionRows(FIXTURE);
    const data = buildExport(rows);
    const res = importAnkiJson(data, { now: NOW });
    // Peru's card is in Filtered Deck 1: studied there, home deck Trivia.
    const peru = res.cards.find((c) => c.filteredDeck)!;
    expect(peru.filteredDeck).toBe('Filtered Deck 1');
    expect(res.notes.find((n) => n.id === peru.noteId)!.deck).toBe('🧠 Trivia');
    // New cards keep Anki's position.
    const fresh = data.cards.filter((c) => c.type === 0);
    for (const c of fresh) expect(res.cards.find((x) => x.ankiId === String(c.cardId))?.position).toBe(c.due);
    // A learning card on its second of two steps (1 step left) is at step 1.
    const learning = data.cards.find((c) => c.type === 1)!;
    expect(learning.stepsLeft).toBeGreaterThan(0);
    const steps = data.deckConfigs[learning.deckName].learnSteps!.length;
    expect(res.cards.find((x) => x.ankiId === String(learning.cardId))!.sched.learningSteps).toBe(Math.max(0, steps - learning.stepsLeft!));
  });

  it('reads notes, scheduling, deck settings and note types', async () => {
    const data = buildExport(await readCollectionRows(FIXTURE));
    expect(data.notes).toHaveLength(7);
    expect(data.notes[0]).toMatchObject({ modelName: 'Basic (and reversed card)', tags: ['a1', 'noun'], fields: { Front: 'หนังสือ', Back: 'book' } });
    expect(data.deckConfigs[THAI]).toMatchObject({ newPerDay: 1, reviewsPerDay: 150, desiredRetention: 0.85, maxInterval: 3650 });
    expect(data.deckConfigs[THAI].weights).toHaveLength(21);
    expect(data.deckConfigs['🧠 Trivia']).toMatchObject({ newPerDay: 3, reviewsPerDay: 200 });
    expect(data.deckConfigs['Filtered Deck 1']).toEqual({ filtered: { reschedule: true, previewSecs: { again: 60, hard: 600, good: 0 } } });
    expect(data.collectionSettings).toMatchObject({ dayStartsAtHour: 4, learnAheadMinutes: 20, newCardsIgnoreReviewLimit: false, applyAllParentLimits: false, collectionCreated: 1794369600 });
    const learning = data.cards.find((c) => c.queue === 1)!;
    expect(learning.due!).toBeGreaterThan(1_000_000_000);
    expect(learning.memoryState!.stability).toBeGreaterThan(0);
    // The card borrowed into the filtered deck reads under its home deck.
    expect(data.cards.filter((c) => c.deckName === 'Filtered Deck 1')).toHaveLength(0);
    expect(data.noteTypes.map((t) => [t.name, t.kind, t.templates.length]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))).toEqual([
      ['Basic', 'normal', 1], ['Basic (and reversed card)', 'normal', 2], ['Cloze', 'cloze', 1],
    ]);
  });

  it("reads the options Anki keeps in the collection's config table, not its defaults", async () => {
    // The fixture as Anki made it: created in UTC, so its creation offset is 0 rather than missing.
    expect(buildExport(await readCollectionRows(FIXTURE)).collectionSettings.creationOffset).toBe(0);

    // The same collection with each option changed, written as Anki writes a config value (JSON in a blob).
    const { DatabaseSync } = await import('node:sqlite');
    const dir = mkdtempSync(join(tmpdir(), 'config-'));
    try {
      const copy = join(dir, 'collection.anki2');
      copyFileSync(FIXTURE, copy);
      const db = new DatabaseSync(copy);
      const set = db.prepare('INSERT OR REPLACE INTO config (KEY, usn, mtime_secs, val) VALUES (?, -1, 0, ?)');
      const values = { rollover: 2, collapseTime: 600, creationOffset: 300, newCardsIgnoreReviewLimit: true, applyAllParentLimits: true, loadBalancerEnabled: false };
      for (const [key, value] of Object.entries(values)) set.run(key, new TextEncoder().encode(JSON.stringify(value)));
      db.close();
      expect(buildExport(await readCollectionRows(copy)).collectionSettings).toEqual({
        dayStartsAtHour: 2, learnAheadMinutes: 10, creationOffset: 300, newCardsIgnoreReviewLimit: true, applyAllParentLimits: true,
        loadBalancer: false, collectionCreated: 1794369600, showIntervals: true, showRemaining: true,
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('keeps when a buried card was buried, and reads it as its ordinary queue', async () => {
    const rows = await readCollectionRows(FIXTURE);
    const review = rows.cards.find((c) => Number(c.queue) === 2)!;
    const buriedAt = new Date(2026, 10, 11, 9, 30);
    review.queue = -3;
    review.mod = buriedAt.getTime() / 1000;
    const res = importAnkiJson(buildExport(rows), { now: NOW });
    const card = res.cards.find((c) => c.ankiId === String(review.id))!;
    expect(card.buriedAt).toBe(buriedAt.toISOString());
    expect(card.sched.state).toBe(2);
    expect(res.cards.filter((c) => c.buriedAt)).toHaveLength(1);
  });

  it('imports with every Anki card, its scheduling and its Anki card id', async () => {
    const data = buildExport(await readCollectionRows(FIXTURE));
    const res = importAnkiJson(data, { now: NOW });
    expect(res.warnings).toEqual([]);
    const book = res.notes.find((n) => n.fields.Front === 'หนังสือ')!;
    const cards = res.cards.filter((c) => c.noteId === book.id);
    expect(cards.map((c) => c.kind)).toEqual(['t0', 't1']);
    expect(cards[0].sched.state).toBe(2);
    // Each card remembers which Anki card it is, so answers can be written back to it.
    expect(cards.map((c) => c.ankiId)).toEqual(data.cards.filter((c) => c.note === book.id).map((c) => String(c.cardId)));
  });
});

describe("a card's last review, as Anki's FSRS reads it", () => {
  it('skips Manual rows and previews in a filtered deck that does not reschedule', async () => {
    const { DatabaseSync } = await import('node:sqlite');
    const { COLLECTION_QUERIES } = await import('../../src/anki/collection');
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE revlog (id INTEGER PRIMARY KEY, cid INTEGER, ease INTEGER, type INTEGER, factor INTEGER)');
    const add = db.prepare('INSERT INTO revlog (id, cid, ease, type, factor) VALUES (?, ?, ?, ?, ?)');
    add.run(1, 7, 3, 1, 2500); // a review
    add.run(2, 7, 3, 3, 0); // a preview (cramming): doesn't count
    add.run(3, 7, 0, 4, 2500); // Set Due Date: doesn't count
    add.run(4, 8, 3, 3, 2500); // a filtered deck that reschedules: counts
    expect(db.prepare(COLLECTION_QUERIES.lastReviews).all().map((r) => [r.cid, r.last])).toEqual([[7, 1], [8, 4]]);
  });
});
