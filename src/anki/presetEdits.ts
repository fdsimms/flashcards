import { DECK_CONFIG_FIELDS as F, deckName, readDeckConfig, readDeckKind } from './collection';
import { decodeMessage, floats, uint, withField, withFields, type Field } from './protobuf';
import { countRescheduleIn, updateMemoryStates, type RetentionResult } from './retentionWrites';
import type { SyncDb } from './sync/collectionSync';
import { COL_MODIFIED_SQL, SCHEMA_CHANGED_SQL } from './writeback';

/**
 * Presets in the kept collection, as Anki's deck options make, rename, assign and remove them
 * (rslib's deckconfig/update.rs `update_deck_configs`), checked against what Anki itself writes in
 * tests/anki/presetEdits.test.ts (make-preset-vectors.py). Each opens one transaction; call it inside
 * `lockAnki` and `withSyncConnection`. Adding, renaming and moving decks sync as any preset or deck
 * change does; removing one changes the collection's schema, as in Anki, so the next sync replaces one
 * collection with the other.
 */

/** The preset Anki can't remove, and every deck of a removed preset moves to. */
export const DEFAULT_PRESET_ID = 1;

/** Anki's own new preset ("Add preset": `get_deck_configs_for_update().defaults`), as Anki 26.09 stores it. */
const ANKI_DEFAULT_CONFIG_HEX =
  '0a080000803f00002041120400002041221c0000803f0000803f0000803f0000803f0000803f0000803f0000803f32548716593e4d84a53fb29d1340c7ba0441c139cd40b459553fd93d41406f12833a40a4ef3f31992a3ea8c64b3f54e3bd3f917e7b3dd49a863e7ffbd23f5af5193f30bbef3f48e10a3f11c7ba3d27c2863d9be61d3e481450c8015d00002040656666a63f6d9a99993f7d0000803f8001949d02880101900101980104a80101b00108c0013cad026666663fc5026666663fe00201';

export const ankiDefaultConfig = () => Uint8Array.from(ANKI_DEFAULT_CONFIG_HEX.match(/../g)!.map((h) => parseInt(h, 16)));

/** A new preset's id as Anki picks one: the time in milliseconds, moved on past any taken. */
async function newPresetId(db: SyncDb, now: Date): Promise<number> {
  let id = now.getTime();
  while (await db.first('SELECT 1 FROM deck_config WHERE id = ?', id)) id++;
  return id;
}

/**
 * Adds a preset named `name`: Anki's defaults ("Add preset"), or a copy of preset `from` ("Clone").
 * Its id, or null when `from` is gone.
 */
export async function addAnkiPreset(db: SyncDb, name: string, from: number | null, now: Date): Promise<number | null> {
  let id: number | null = null;
  await db.transaction(async () => { id = await insertPreset(db, name, from, now); });
  return id;
}

/** `addAnkiPreset`'s work, inside the caller's transaction. */
async function insertPreset(db: SyncDb, name: string, from: number | null, now: Date): Promise<number | null> {
  const config = await sourceConfig(db, from);
  if (!config) return null;
  const id = await newPresetId(db, now);
  await db.run('INSERT INTO deck_config (id, name, mtime_secs, usn, config) VALUES (?, ?, ?, -1, ?)', id, name, Math.floor(now.getTime() / 1000), config);
  await db.run(COL_MODIFIED_SQL, now.getTime());
  return id;
}

/** A new preset's config: Anki's defaults (null), or preset `from`'s. */
async function sourceConfig(db: SyncDb, from: number | null): Promise<Uint8Array | undefined> {
  return from === null ? ankiDefaultConfig() : (await db.first<{ config: Uint8Array }>('SELECT config FROM deck_config WHERE id = ?', from))?.config;
}

/**
 * Adds a preset as `addAnkiPreset` does and moves `deckId` to it (`moveDecksToPreset`), in one transaction:
 * Anki's Add preset and Clone preset, saved. The new preset's id and the cards rescheduled, or null when
 * `from` is gone.
 */
export async function addAnkiPresetFor(db: SyncDb, name: string, from: number | null, deckId: number, move: PresetMove, now: Date): Promise<{ id: number; rescheduled: number } | null> {
  let out: { id: number; rescheduled: number } | null = null;
  await db.transaction(async () => {
    const id = await insertPreset(db, name, from, now);
    if (id === null) return;
    const moved = await moveDecks(db, [deckId], id, move, now, {});
    out = { id, rescheduled: moved?.rescheduled ?? 0 };
  });
  return out;
}

/** Renames a preset. False when Anki has no such preset. */
export async function renameAnkiPreset(db: SyncDb, presetId: number, name: string, now: Date): Promise<boolean> {
  if (!(await db.first('SELECT 1 FROM deck_config WHERE id = ?', presetId))) return false;
  await db.transaction(async () => {
    await db.run('UPDATE deck_config SET name = ?, mtime_secs = ?, usn = -1 WHERE id = ?', name, Math.floor(now.getTime() / 1000), presetId);
    await db.run(COL_MODIFIED_SQL, now.getTime());
  });
  return true;
}

/** Every preset's id and name, and the normal decks on each, by name. */
export async function readAnkiPresets(db: SyncDb): Promise<{ id: number; name: string; decks: string[] }[]> {
  const presets = await db.all<{ id: number; name: string }>('SELECT id, name FROM deck_config NOT INDEXED ORDER BY id');
  const decks = await db.all<{ name: string; kind: Uint8Array }>('SELECT name, kind FROM decks NOT INDEXED');
  const ids = new Set(presets.map((p) => Number(p.id)));
  const on = new Map<number, string[]>();
  for (const d of decks) {
    const kind = readDeckKind(d.kind);
    if (!kind) continue;
    // A deck whose preset is gone is studied with Default's, as Anki reads it.
    const id = ids.has(kind.configId) ? kind.configId : DEFAULT_PRESET_ID;
    on.set(id, [...(on.get(id) ?? []), deckName(d.name)]);
  }
  return presets.map((p) => ({ id: Number(p.id), name: p.name, decks: (on.get(Number(p.id)) ?? []).sort((a, b) => a.localeCompare(b)) }));
}

/** How many answers the cards of the decks on a preset have (at home or in a filtered deck): the history Optimize reads. */
export async function presetReviewCount(db: SyncDb, presetId: number): Promise<number> {
  const ids = (await db.all<DeckRow>('SELECT id, name, kind FROM decks NOT INDEXED')).filter((r) => readDeckKind(r.kind)?.configId === presetId).map((r) => Number(r.id));
  if (!ids.length) return 0;
  const list = ids.join(',');
  return (await db.first<{ n: number }>(
    `SELECT COUNT(*) AS n FROM revlog WHERE ease BETWEEN 1 AND 4 AND cid IN (SELECT id FROM cards WHERE did IN (${list}) OR (odid != 0 AND odid IN (${list})))`,
  ))?.n ?? 0;
}

/** What moving decks to a preset reads besides them: whether to reschedule, and Anki's day. */
export interface PresetMove {
  /** "Reschedule cards on change", for cards whose retention or weights change. */
  reschedule: boolean;
  today: number;
  nextDayStartSecs: number;
  weekdayOf?: (day: number) => number;
}

/** Deck.Normal's fields (proto/anki/decks.proto) "Save to all subdecks" copies from the deck it's saved from. */
const NORMAL = { configId: 1, reviewLimit: 6, newLimit: 7, reviewLimitToday: 8, newLimitToday: 9, desiredRetention: 10 };
const KIND_NORMAL = 1;
const OWN_FIELDS = [NORMAL.reviewLimit, NORMAL.newLimit, NORMAL.reviewLimitToday, NORMAL.newLimitToday, NORMAL.desiredRetention];

interface DeckRow { id: number; name: string; kind: Uint8Array }

/** A preset's learning steps, relearning steps (as stored, f32 minutes), insertion order, weights and retention: what a move compares. */
function presetTraits(config: Uint8Array | undefined) {
  if (!config) return undefined;
  const msg = decodeMessage(config);
  return {
    learn: floats(msg, F.learnSteps),
    relearn: floats(msg, F.relearnSteps),
    // NewCardInsertOrder (deck_config.proto field 20): 0 due, 1 random.
    insertOrder: uint(msg, 20) ?? 0,
    weights: [F.fsrsParams6, F.fsrsParams5, F.fsrsParams4].map((n) => floats(msg, n)).find((w) => w.length > 0) ?? [],
    easyDays: floats(msg, F.easyDays),
    retention: readDeckConfig(config).desiredRetention ?? 0.9,
  };
}
const sameList = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * rslib's `new_remaining_steps`: how many steps a (re)learning card has left once its steps change from
 * `old` to `next`, kept at the step it had reached; undefined when that's what it has.
 */
export function remainingStepsAfter(remaining: number, old: number[], next: number[]): number | undefined {
  const left = remaining % 1000;
  let out: number;
  if (old.length === 0) {
    out = left;
  } else {
    const lastIndex = old.length - (left + 1);
    const pos = lastIndex < 0 ? -1 : [...next].reverse().findIndex((s) => s <= old[lastIndex]);
    out = Math.max(pos < 0 ? next.length : pos, 1);
  }
  return out !== left ? out : undefined;
}

/**
 * Anki's `adjust_remaining_steps_in_deck`: the learning and relearning cards of `deckId` (at home or in a
 * filtered deck) keep the step they'd reached when the steps change.
 */
export async function adjustRemainingSteps(db: SyncDb, deckId: number, old: { learn: number[]; relearn: number[] }, next: { learn: number[]; relearn: number[] }, now: Date): Promise<number> {
  let n = 0;
  for (const [type, from, to] of [[1, old.learn, next.learn], [3, old.relearn, next.relearn]] as const) {
    if (sameList(from, to)) continue;
    const cards = await db.all<{ id: number; left: number }>('SELECT id, left FROM cards WHERE type = ? AND (did = ? OR (odid != 0 AND odid = ?))', type, deckId, deckId);
    for (const c of cards) {
      const left = remainingStepsAfter(c.left, [...from], [...to]);
      if (left === undefined) continue;
      await db.run('UPDATE cards SET left = ?, mod = ?, usn = -1 WHERE id = ?', left, Math.floor(now.getTime() / 1000), c.id);
      n++;
    }
  }
  return n;
}

/**
 * Anki's `sort_deck`: a deck's new cards numbered again from 1 for its new preset's insertion order, by
 * note id (Due), or notes in a random order (Random, shuffled by `random` as Anki shuffles with its own).
 */
async function sortNewCards(db: SyncDb, deckId: number, order: number, now: Date, random: () => number): Promise<void> {
  const cards = await db.all<{ id: number; nid: number; odid: number; type: number }>(
    'SELECT id, nid, odid, type FROM cards WHERE type = 0 AND (did = ? OR (odid != 0 AND odid = ?))', deckId, deckId,
  );
  const nids = [...new Set(cards.map((c) => Number(c.nid)))];
  if (order === 1) {
    for (let i = nids.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [nids[i], nids[j]] = [nids[j], nids[i]];
    }
  } else {
    nids.sort((a, b) => a - b);
  }
  const position = new Map(nids.map((nid, i) => [nid, i + 1]));
  for (const c of cards) {
    const pos = position.get(Number(c.nid))!;
    await db.run(`UPDATE cards SET ${c.odid !== 0 ? 'odue' : 'due'} = ?, mod = ?, usn = -1 WHERE id = ?`, pos, Math.floor(now.getTime() / 1000), c.id);
  }
}

type Traits = NonNullable<ReturnType<typeof presetTraits>>;

/** Anki's test for a deck whose cards' memory states are worked out again: other weights, another retention, or (rescheduling) other easy days. */
function needsRecompute(before: Traits | undefined, next: Traits, previousRetention: number | undefined, retention: number, reschedule: boolean): boolean {
  if (!before || previousRetention === undefined) return true;
  return !sameList(before.weights, next.weights) || Math.abs(previousRetention - retention) > 1e-6 || (reschedule && !sameList(before.easyDays, next.easyDays));
}

/**
 * How many cards moving these decks to `target` would reschedule (with `ownFrom`'s own retention for
 * "Save to all subdecks"): the review cards of the decks whose memory states it works out again. What the
 * screen asks about, counted as `moveDecksToPreset` then moves them.
 */
export async function countMoveReschedule(db: SyncDb, deckIds: number[], target: number | { newFrom: number | null }, ownFrom?: number): Promise<number> {
  const presets = new Map((await db.all<{ id: number; config: Uint8Array }>('SELECT id, config FROM deck_config')).map((p) => [Number(p.id), p.config]));
  // A preset not made yet (`newFrom`, as `addAnkiPreset` takes it) is counted from the config it would have.
  const next = presetTraits(typeof target === 'number' ? presets.get(target) : await sourceConfig(db, target.newFrom));
  if (!next) return 0;
  const rows = (await db.all<DeckRow>('SELECT id, name, kind FROM decks NOT INDEXED')).filter((r) => deckIds.includes(Number(r.id)) && readDeckKind(r.kind));
  const from = ownFrom === undefined ? undefined : rows.concat(await db.all<DeckRow>('SELECT id, name, kind FROM decks WHERE id = ?', ownFrom)).find((r) => Number(r.id) === ownFrom);
  const ownRetention = from ? readDeckKind(from.kind)?.desiredRetention : undefined;
  const reached = rows.filter((r) => {
    const was = readDeckKind(r.kind)!;
    const before = presetTraits(presets.get(was.configId));
    const retention = (ownFrom === undefined ? was.desiredRetention : ownRetention) ?? next.retention;
    return needsRecompute(before, next, was.desiredRetention ?? before?.retention, retention, true);
  });
  return countRescheduleIn(db, reached.map((r) => Number(r.id)));
}

/**
 * Moves normal decks to `presetId` as Anki's deck options do when another preset is chosen (and, with
 * `ownFrom`, "Save to all subdecks", which also gives each deck that deck's own limits and retention):
 * each deck's config id changes; its new cards are numbered again when the insertion order differs; its
 * learning cards keep the step they'd reached when the steps differ; and when the weights or a deck's
 * retention differ, its cards' memory states are worked out again from their review logs, rescheduled with
 * `move.reschedule` (`updateMemoryStates`). Null when Anki has no such preset.
 */
export async function moveDecksToPreset(
  db: SyncDb, deckIds: number[], presetId: number, move: PresetMove, now: Date,
  opts: { ownFrom?: number; random?: () => number } = {},
): Promise<RetentionResult | null> {
  let result: RetentionResult | null = null;
  await db.transaction(async () => { result = await moveDecks(db, deckIds, presetId, move, now, opts); });
  return result;
}

/** `moveDecksToPreset`'s work, inside the caller's transaction. */
async function moveDecks(
  db: SyncDb, deckIds: number[], presetId: number, move: PresetMove, now: Date,
  opts: { ownFrom?: number; random?: () => number },
): Promise<RetentionResult | null> {
  const target = await db.first<{ config: Uint8Array }>('SELECT config FROM deck_config WHERE id = ?', presetId);
  if (!target) return null;
  const presets = new Map((await db.all<{ id: number; config: Uint8Array }>('SELECT id, config FROM deck_config')).map((p) => [Number(p.id), p.config]));
  const rows = (await db.all<DeckRow>('SELECT id, name, kind FROM decks NOT INDEXED')).filter((r) => deckIds.includes(Number(r.id)) && readDeckKind(r.kind));
  const from = opts.ownFrom === undefined ? undefined : (await db.first<DeckRow>('SELECT id, name, kind FROM decks WHERE id = ?', opts.ownFrom));
  const fromNormal = from ? decodeMessage(from.kind).get(KIND_NORMAL)?.[0] : undefined;
  const next = presetTraits(target.config)!;
  const recompute: { id: number; name: string; retention: number }[] = [];
  for (const row of rows) {
    const was = readDeckKind(row.kind)!;
    const before = presetTraits(presets.get(was.configId));
    const normal = decodeMessage(row.kind).get(KIND_NORMAL)![0];
    const set: Record<number, Field[]> = { [NORMAL.configId]: [{ wire: 0, value: BigInt(presetId) }] };
    if (fromNormal?.wire === 2) {
      const own = decodeMessage(fromNormal.value);
      for (const n of OWN_FIELDS) set[n] = own.get(n) ?? [];
    }
    const kind = withField(row.kind, KIND_NORMAL, withFields(normal.value as Uint8Array, set));
    await db.run('UPDATE decks SET kind = ?, mtime_secs = ?, usn = -1 WHERE id = ?', kind, Math.floor(now.getTime() / 1000), row.id);
    const after = readDeckKind(kind)!;
    if ((before?.insertOrder ?? 0) !== next.insertOrder) await sortNewCards(db, Number(row.id), next.insertOrder, now, opts.random ?? Math.random);
    if (before) await adjustRemainingSteps(db, Number(row.id), before, next, now);
    const retention = after.desiredRetention ?? next.retention;
    if (needsRecompute(before, next, was.desiredRetention ?? before?.retention, retention, move.reschedule)) {
      recompute.push({ id: Number(row.id), name: deckName(row.name), retention });
    }
  }
  await db.run(COL_MODIFIED_SQL, now.getTime());
  if (!recompute.length) return { decks: [], rescheduled: 0, changed: 0 };
  return updateMemoryStates(db, { presetId, decks: recompute, ...move }, now);
}

/**
 * Removes a preset as Anki's deck options do: its decks move to Default (`moveDecksToPreset`, their own
 * limits kept: Anki also copies the open deck's own limits onto them, a side effect of its one save path
 * that Franki leaves out), the preset is deleted, and the collection's schema is marked changed, so the
 * next sync has to replace one collection with the other. Default can't be removed. Null when Anki has no
 * such preset.
 */
export async function removeAnkiPreset(db: SyncDb, presetId: number, move: PresetMove, now: Date): Promise<RetentionResult | null> {
  if (presetId === DEFAULT_PRESET_ID) throw new Error("Anki's Default preset can't be removed.");
  if (!(await db.first('SELECT 1 FROM deck_config WHERE id = ?', presetId))) return null;
  const decks = (await db.all<DeckRow>('SELECT id, name, kind FROM decks NOT INDEXED')).filter((r) => readDeckKind(r.kind)?.configId === presetId).map((r) => Number(r.id));
  let moved: RetentionResult | null = null;
  await db.transaction(async () => {
    moved = await moveDecks(db, decks, DEFAULT_PRESET_ID, move, now, {});
    await db.run('DELETE FROM deck_config WHERE id = ?', presetId);
    await db.run(SCHEMA_CHANGED_SQL, now.getTime());
    await db.run(COL_MODIFIED_SQL, now.getTime());
  });
  return moved;
}
