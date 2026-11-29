import { fuzzSeed } from '../core/ankiFuzz';
import { lastAnswerOf, rescheduledInterval, type RevlogEntryLite } from '../core/retentionReschedule';
import { fsrsDecay } from '../core/scheduler';
import { DECK_CONFIG_FIELDS as F, deckName, readDeckConfig, readDeckKind } from './collection';
import { ignoreBeforeMs, memoryStateFromLog, type ReplayRevlog } from '../core/memoryReplay';
import { decodeMessage, float, floats, string, utf8Decode } from './protobuf';
import { manualRevlog, REVLOG_RESCHEDULED } from './rescheduleWrites';
import type { SyncDb } from './sync/collectionSync';
import { parseJson } from './sync/json';
import { COL_MODIFIED_SQL, REVLOG_INSERT_SQL, nextRevlogId, revlogParams } from './writeback';

/**
 * A preset's new desired retention reaching its cards in the kept collection, as Anki's deck
 * options write it (rslib's deckconfig/update.rs, then scheduler/fsrs/memory_state.rs): every
 * studied card of a deck whose retention changed has the new retention written into its data
 * (`dr`, with the weights' `decay`), and with "Reschedule cards on change" each review card that
 * isn't suspended and has been answered gets a new interval and due date (src/core/
 * retentionReschedule.ts) and one "Rescheduled" review log row (type 5). Rows change with usn -1
 * and the collection is stamped modified, so a sync sends them. Checked against what Anki 26.09
 * writes in tests/anki/retentionWrites.test.ts (make-retention-vectors.py).
 *
 * A deck's retention changes with its preset's only when the deck has no retention of its own
 * (Anki's "This deck"), so those decks and their cards are left as they are. A deck's own retention
 * set or taken off (`deckId`) reaches that deck's cards alone, not its subdecks', the same way
 * (make-retention-vectors.py's "own" cases).
 */

const DAY_SECS = 86400;

interface Target { id: number; did: number; odid: number; odue: number; type: number; queue: number; due: number; ivl: number; factor: number; reps: number; lapses: number; data: string }

/** The decks a change to `presetId`'s retention reaches: normal decks on it with no retention of their own. */
export async function retentionDecks(db: SyncDb): Promise<(presetId: number) => { id: number; name: string }[]> {
  const rows = await db.all<{ id: number; name: string; kind: Uint8Array }>('SELECT id, name, kind FROM decks NOT INDEXED');
  const decks = rows.map((r) => ({ id: Number(r.id), name: deckName(r.name), kind: readDeckKind(r.kind) }));
  return (presetId) => decks.filter((d) => d.kind?.configId === presetId && d.kind.desiredRetention === undefined).map(({ id, name }) => ({ id, name }));
}

/** The studied cards of those decks, at home or in a filtered deck (Anki's `did:` search reads both). */
async function targetCards(db: SyncDb, deckIds: number[]): Promise<Target[]> {
  if (!deckIds.length) return [];
  const ids = deckIds.join(',');
  return db.all<Target>(
    `SELECT id, did, odid, odue, type, queue, due, ivl, factor, reps, lapses, data FROM cards WHERE type != 0 AND (did IN (${ids}) OR (odid != 0 AND odid IN (${ids}))) ORDER BY id`,
  );
}

async function revlogOf(db: SyncDb, cid: number): Promise<(RevlogEntryLite & ReplayRevlog)[]> {
  return db.all<RevlogEntryLite & ReplayRevlog>('SELECT id, ease, ivl, type, factor, lastIvl FROM revlog WHERE cid = ? ORDER BY id', cid);
}

/** Whether rescheduling moves this card: a review, not suspended, with an answer that counts. */
const reschedules = (c: Target, revlog: RevlogEntryLite[]) => c.type === 2 && c.queue !== -1 && lastAnswerOf(revlog) !== undefined;

/** The decks a change reaches: `deckId` alone for a deck's own retention, else the preset's decks without one of their own. */
async function changedDecks(db: SyncDb, presetId: number, deckId?: number): Promise<{ id: number; name: string }[]> {
  if (deckId === undefined) return (await retentionDecks(db))(presetId);
  const row = await db.first<{ id: number; name: string }>('SELECT id, name FROM decks WHERE id = ?', deckId);
  return row ? [{ id: Number(row.id), name: deckName(row.name) }] : [];
}

/**
 * How many cards rescheduling for a change to `presetId`'s retention would move, or with `deckId` to that
 * deck's own: what the screen asks about.
 */
export async function countRetentionReschedule(db: SyncDb, presetId: number, deckId?: number): Promise<number> {
  return countRescheduleIn(db, (await changedDecks(db, presetId, deckId)).map((d) => d.id));
}

/** How many cards of these decks (not their subdecks) rescheduling would move when their memory states are worked out again. */
export async function countRescheduleIn(db: SyncDb, deckIds: number[]): Promise<number> {
  let n = 0;
  for (const c of await targetCards(db, deckIds)) if (reschedules(c, await revlogOf(db, c.id))) n++;
  return n;
}

function readData(data: string): Record<string, unknown> {
  try {
    const parsed = data ? JSON.parse(data) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function configValue(db: SyncDb, key: string): Promise<unknown> {
  const row = await db.first<{ val: Uint8Array }>('SELECT val FROM config WHERE KEY = ?', key);
  if (!row) return undefined;
  try { return parseJson(utf8Decode(row.val)); } catch { return undefined; }
}

/** The load balancer's counts for one preset, as the Rescheduler builds them before any card moves. */
async function presetLoad(db: SyncDb, presetId: number, today: number, nextDayStartSecs: number) {
  const decks = await db.all<{ id: number; kind: Uint8Array }>('SELECT id, kind FROM decks NOT INDEXED');
  const onPreset = new Set(decks.filter((d) => readDeckKind(d.kind)?.configId === presetId).map((d) => Number(d.id)));
  const dueByDay = new Map<number, number>();
  // rslib's storage/card/deck_due_counts.sql: review cards, not suspended, at home.
  const due = await db.all<{ did: number; due: number; n: number }>(
    'SELECT CASE WHEN odid = 0 THEN did ELSE odid END AS did, CASE WHEN odid = 0 THEN due ELSE odue END AS due, COUNT() AS n FROM cards WHERE type = 2 AND queue != -1 GROUP BY 1, 2',
  );
  let todayLoad = 0;
  for (const r of due) {
    if (!onPreset.has(Number(r.did))) continue;
    dueByDay.set(r.due, (dueByDay.get(r.due) ?? 0) + r.n);
    if (r.due <= today) todayLoad += r.n;
  }
  // rslib's storage/revlog/studied_today_by_deck.sql: cards answered today, by home deck.
  const studied = await db.all<{ did: number; n: number }>(
    `SELECT CASE WHEN c.odid = 0 THEN c.did ELSE c.odid END AS did, COUNT(DISTINCT r.cid) AS n FROM revlog AS r JOIN cards AS c ON r.cid = c.id
     WHERE r.id > ? AND r.ease > 0 AND (r.type < 3 OR r.factor != 0) GROUP BY 1`,
    (nextDayStartSecs - DAY_SECS) * 1000,
  );
  for (const r of studied) if (onPreset.has(Number(r.did))) todayLoad += r.n;
  return { dueByDay, todayLoad };
}

export interface RetentionChange {
  /** The preset whose retention changed, or the preset of `deckId`. */
  presetId: number;
  /** A deck whose own retention was set or taken off ("This deck"), on `presetId`. */
  deckId?: number;
  /** The new desired retention its cards take: the preset's, or the deck's own (the preset's again when taken off). */
  retention: number;
  /** Move review cards' due dates to the new retention ("Reschedule cards on change"). */
  reschedule: boolean;
  /** Anki's day number today, and when the next study day starts (unix seconds). */
  today: number;
  nextDayStartSecs: number;
  /** The weekday (Monday 0) of Anki day `day`, for easy days; by default this device's, as Anki reads it. */
  weekdayOf?: (day: number) => number;
}

export interface RetentionResult {
  /** The decks the change reached, by name. */
  decks: string[];
  /** Cards given a new due date. */
  rescheduled: number;
  /** Cards written at all (the new retention in their data, a new date or both). */
  changed: number;
}

/**
 * Writes a retention change into the cards of the decks it reaches, and says which decks those
 * were and how many cards it changed and rescheduled. It opens no transaction of its own: call it inside the one that
 * saves the preset (`setAnkiPresetOptions`'s `onRetentionChange`), after the preset is written, since it reads the
 * preset's weights, maximum interval and easy days from there.
 */
export async function applyRetentionChange(db: SyncDb, change: RetentionChange, now: Date): Promise<RetentionResult> {
  const decks = await changedDecks(db, change.presetId, change.deckId);
  return updateMemoryStates(db, { ...change, decks: decks.map((d) => ({ ...d, retention: change.retention })) }, now);
}

/** Anki's `update_memory_state` for one preset: what it's given. */
export interface MemoryUpdate {
  /** The preset the decks now use: its weights, maximum interval, easy days, historical retention and "Ignore reviews before". */
  presetId: number;
  /** The decks whose cards are updated (not their subdecks), each with the desired retention its cards take. */
  decks: { id: number; name: string; retention: number }[];
  reschedule: boolean;
  today: number;
  nextDayStartSecs: number;
  weekdayOf?: (day: number) => number;
}

/** The preset's values the update reads, its weights as the f32 Anki stores (`readDeckConfig` rounds them). */
function presetForUpdate(config: Uint8Array) {
  const msg = decodeMessage(config);
  const c = readDeckConfig(config);
  const weights = [F.fsrsParams6, F.fsrsParams5, F.fsrsParams4].map((n) => floats(msg, n)).find((w) => w.length > 0) ?? [];
  return {
    weights, easyDays: c.easyDays, maxInterval: c.maxInterval ?? 36500,
    // Anki's presets always carry these; a preset written without one reads as Anki's defaults.
    historicalRetention: float(msg, F.historicalRetention) || 0.9,
    ignoreBeforeMs: ignoreBeforeMs(string(msg, F.ignoreRevlogsBefore) ?? ''),
  };
}

/**
 * Anki's `update_memory_state` (rslib's scheduler/fsrs/memory_state.rs) for the cards of `u.decks`, at home
 * or in a filtered deck, that have a review log: each card's memory state is worked out again from its log
 * with the preset's weights (`memoryStateFromLog`), or taken off when the log holds nothing FSRS reads, and
 * it takes its deck's retention and the weights' decay. With `reschedule`, review cards then get new due
 * dates as `applyRetentionChange` describes. Opens no transaction of its own.
 */
export async function updateMemoryStates(db: SyncDb, u: MemoryUpdate, now: Date): Promise<RetentionResult> {
  const conf = await db.first<{ config: Uint8Array }>('SELECT config FROM deck_config WHERE id = ?', u.presetId);
  if (!conf) return { decks: [], rescheduled: 0, changed: 0 };
  const preset = presetForUpdate(conf.config);
  const retentionOf = new Map(u.decks.map((d) => [d.id, d.retention]));
  const cards = await targetCards(db, u.decks.map((d) => d.id));
  const decay = Number(fsrsDecay(preset.weights).toFixed(3));
  const nowSecs = Math.floor(now.getTime() / 1000);
  const replay = { weights: preset.weights, nextDayAtSecs: u.nextDayStartSecs, historicalRetention: preset.historicalRetention, ignoreBeforeMs: preset.ignoreBeforeMs };

  const balanced = u.reschedule && (await configValue(db, 'loadBalancerEnabled')) !== false;
  const load = balanced ? await presetLoad(db, u.presetId, u.today, u.nextDayStartSecs) : undefined;
  // day-ms-ok: Anki adds whole days of seconds to the next day's start here too.
  const weekdayOf = u.weekdayOf ?? ((day: number) => (new Date((u.nextDayStartSecs + (day - u.today - 1) * DAY_SECS) * 1000).getDay() + 6) % 7);

  // Only cards with a review log are read (`revlog_for_srs`). Anki updates the ones whose log FSRS can't
  // use first, then the rest by how many reviews their history has, fewest first, which decides the
  // load balancer's counts as it goes.
  const withLog = (await Promise.all(cards.map(async (c) => ({ card: c, revlog: await revlogOf(db, c.id) })))).filter((x) => x.revlog.length > 0);
  const worked = withLog.map((x, i) => ({ ...x, i, memory: memoryStateFromLog(x.revlog, replay) }));
  const ordered = [
    ...worked.filter((x) => !x.memory),
    ...worked.filter((x) => x.memory).sort((a, b) => a.memory!.reviews - b.memory!.reviews || a.i - b.i),
  ];

  let revlogId = (await db.first<{ m: number | null }>('SELECT max(id) AS m FROM revlog'))?.m ?? null;
  let rescheduled = 0;
  let changed = 0;
  for (const { card, revlog, memory } of ordered) {
    const data = readData(card.data);
    const before = JSON.stringify(data);
    const dr = retentionOf.get(card.odid !== 0 ? card.odid : card.did) ?? u.decks[0]?.retention ?? 0.9;
    data.dr = Number(dr.toFixed(2));
    data.decay = decay;
    if (memory) {
      data.s = roundF32(memory.stability, 4);
      data.d = roundF32(memory.difficulty, 3);
    } else {
      delete data.s;
      delete data.d;
    }
    let next: Target = { ...card, data: JSON.stringify(data) };
    const last = lastAnswerOf(revlog);
    if (u.reschedule && memory && last && reschedules(card, revlog)) {
      const elapsed = Math.floor(Math.max(0, u.nextDayStartSecs - last.at) / DAY_SECS);
      const ivl = rescheduledInterval({
        stability: memory.stability, desiredRetention: dr, weights: preset.weights, maxInterval: preset.maxInterval,
        previousInterval: last.previousInterval, daysElapsed: elapsed,
        seed: fuzzSeed(String(card.id), Math.max(0, card.reps - 1)),
        balance: load ? { today: u.today, dueByDay: load.dueByDay, todayLoad: load.todayLoad, easyDays: preset.easyDays, weekdayOf } : undefined,
      });
      const newDue = u.today - elapsed + ivl;
      const dueBefore = card.odue !== 0 ? card.odue : card.due;
      if (load) {
        const was = load.dueByDay.get(dueBefore);
        if (was !== undefined) load.dueByDay.set(dueBefore, was - 1);
        load.dueByDay.set(newDue, (load.dueByDay.get(newDue) ?? 0) + 1);
        if (dueBefore <= u.today && newDue > u.today) load.todayLoad -= 1;
        if (dueBefore > u.today && newDue <= u.today) load.todayLoad += 1;
      }
      next = card.odue !== 0 ? { ...next, ivl, odue: newDue } : { ...next, ivl, due: newDue };
      revlogId = nextRevlogId(now.getTime(), revlogId);
      await db.run(REVLOG_INSERT_SQL, ...revlogParams(manualRevlog(next, card.ivl, revlogId, card.id, REVLOG_RESCHEDULED)));
      rescheduled++;
    } else if (next.data === before) {
      continue;
    }
    await db.run('UPDATE cards SET ivl = ?, due = ?, odue = ?, data = ?, mod = ?, usn = -1 WHERE id = ?', next.ivl, next.due, next.odue, next.data, nowSecs, card.id);
    changed++;
  }
  await db.run(COL_MODIFIED_SQL, now.getTime());
  return { decks: u.decks.map((d) => d.name), rescheduled, changed };
}

/** rslib's `round_to_places` on an f32, as the card's data keeps a memory state. */
function roundF32(v: number, places: number): number {
  const factor = Math.fround(10 ** places);
  return Number((Math.round(Math.fround(Math.fround(v) * factor)) / factor).toFixed(places));
}
