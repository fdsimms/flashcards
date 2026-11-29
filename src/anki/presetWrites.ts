import type { PresetOptions } from '../core/presetOptions';
import { easyDaysOf, type DeckOwnChange, type PresetMore } from '../core/presetMore';
import { DECK_CONFIG_FIELDS as F, deckName, readDeckConfig, readDeckKind } from './collection';
import { floatField, floats, packedFloatsField, withField, withFields, decodeMessage, type Field } from './protobuf';
import { adjustRemainingSteps } from './presetEdits';
import type { SyncDb } from './sync/collectionSync';
import { COL_MODIFIED_SQL } from './writeback';

/**
 * A change to a deck options preset, written into the kept Anki collection the way Anki writes
 * one (rslib's deckconfig update): the row's `config` edited in place so every setting Franki
 * doesn't read survives, `mtime_secs` set, `usn` -1 so the next sync sends it
 * (`deckConfigJson`), and the collection stamped modified. Runs on a connection of its own to
 * the kept collection (`withSyncConnection`), inside `lockAnki`.
 */

/** `then` runs in the same transaction, after the preset is written: a change it makes to cards rolls back with the preset. */
async function writeConfig(db: SyncDb, presetId: number, config: Uint8Array, now: Date, then?: () => Promise<void>) {
  await db.transaction(async () => {
    await db.run('UPDATE deck_config SET config = ?, mtime_secs = ?, usn = -1 WHERE id = ?', config, Math.floor(now.getTime() / 1000), presetId);
    await db.run(COL_MODIFIED_SQL, now.getTime());
    if (then) await then();
  });
}

/** Deck.KindContainer.normal, and Deck.Normal's own values (proto/anki/decks.proto): "This deck" limits and retention, and today-only limits (DayLimit). */
const KIND_NORMAL = 1;
const NORMAL = { reviewLimit: 6, newLimit: 7, reviewLimitToday: 8, newLimitToday: 9, desiredRetention: 10 };
const DAY_LIMIT = { limit: 1, today: 2 };

export type { DeckOwnChange };

/** A deck's row, found by reading the whole table and comparing names (a lookup by name needs Anki's collation). */
async function deckRowNamed(db: SyncDb, deck: string) {
  const native = deck.split('::').join('\x1f');
  return (await db.all<{ id: number; name: string; kind: Uint8Array }>('SELECT id, name, kind FROM decks NOT INDEXED')).find((r) => r.name === native);
}

/** A normal deck's id and the preset it uses, or undefined when Anki has no such normal deck. */
export async function readAnkiDeckRef(db: SyncDb, deck: string): Promise<{ id: number; presetId: number } | undefined> {
  const row = await deckRowNamed(db, deck);
  const kind = row ? readDeckKind(row.kind) : undefined;
  return row && kind ? { id: Number(row.id), presetId: kind.configId } : undefined;
}

/**
 * Sets a deck's own values (Anki's "This deck" and "Today only"; `DeckOwnChange`, src/core/presetMore.ts),
 * which win over its preset's for that deck alone, so the other decks on the preset keep theirs. The
 * deck's bytes are edited in place, so everything else in it survives; the fields are optional, so 0 is
 * written as 0, not left out. False when Anki has no such normal deck. `onRetentionChange` runs when the
 * retention is named, in the same transaction after the deck is written, given the deck's id and preset,
 * for what Anki writes into its cards then (`applyRetentionChange`, retentionWrites.ts).
 */
export async function setAnkiDeckOwn(db: SyncDb, deck: string, change: DeckOwnChange, today: number, now: Date, onRetentionChange?: (deck: { id: number; presetId: number }) => Promise<void>): Promise<boolean> {
  const row = await deckRowNamed(db, deck);
  const normal = row ? decodeMessage(row.kind).get(KIND_NORMAL)?.[0] : undefined;
  if (!row || normal?.wire !== 2) return false;
  const set: Record<number, Field[]> = {};
  const opt = (v: number | null): Field[] => (v === null ? [] : [{ wire: 0, value: BigInt(v) }]);
  const day = (v: number | null): Field[] => (v === null ? [] : [{ wire: 2, value: withFields(new Uint8Array(0), { [DAY_LIMIT.limit]: [{ wire: 0, value: BigInt(v) }], [DAY_LIMIT.today]: [{ wire: 0, value: BigInt(today) }] }) }]);
  if (change.newLimit !== undefined) set[NORMAL.newLimit] = opt(change.newLimit);
  if (change.reviewLimit !== undefined) set[NORMAL.reviewLimit] = opt(change.reviewLimit);
  if (change.desiredRetention !== undefined) set[NORMAL.desiredRetention] = change.desiredRetention === null ? [] : [floatField(change.desiredRetention)];
  if (change.newToday !== undefined) set[NORMAL.newLimitToday] = day(change.newToday);
  if (change.reviewToday !== undefined) set[NORMAL.reviewLimitToday] = day(change.reviewToday);
  if (Object.keys(set).length === 0) return true;
  const kind = withField(row.kind, KIND_NORMAL, withFields(normal.value, set));
  await db.transaction(async () => {
    await db.run('UPDATE decks SET kind = ?, mtime_secs = ?, usn = -1 WHERE id = ?', kind, Math.floor(now.getTime() / 1000), row.id);
    await db.run(COL_MODIFIED_SQL, now.getTime());
    if (change.desiredRetention !== undefined && onRetentionChange) await onRetentionChange({ id: Number(row.id), presetId: readDeckKind(kind)!.configId });
  });
  return true;
}

/**
 * Sets a deck's own daily new card limit (Anki's deck options, "This deck"), as the daily goal does
 * (src/core/dailyGoal.ts) so the other decks on the preset keep theirs (`setAnkiDeckOwn`); null takes it
 * off. False when Anki has no such normal deck.
 */
export async function setAnkiDeckNewLimit(db: SyncDb, deck: string, limit: number | null, now: Date): Promise<boolean> {
  if ((await readAnkiDeckNewLimit(db, deck)) === limit) return true;
  return setAnkiDeckOwn(db, deck, { newLimit: limit }, 0, now);
}

/** A deck's own daily new card limit in the collection (Anki's "This deck"): null when it has none, undefined when Anki has no such normal deck. */
export async function readAnkiDeckNewLimit(db: SyncDb, deck: string): Promise<number | null | undefined> {
  const row = await deckRowNamed(db, deck);
  const kind = row ? readDeckKind(row.kind) : undefined;
  return kind ? (kind.newLimit ?? null) : undefined;
}

/** One deck on a preset, and the values it sets for itself (Deck.Normal), which the preset's don't reach. */
export interface PresetDeck {
  name: string;
  own: { newPerDay?: number; reviewsPerDay?: number; desiredRetention?: number };
}

export interface AnkiPreset {
  id: number;
  name: string;
  options: PresetOptions;
  /** The rest of its options, as Anki options' other groups show them (src/core/presetMore.ts). */
  more: PresetMore;
  /** Its FSRS weights, none when it was never optimized (Anki's defaults). */
  weights: number[];
  /** Every normal deck that uses it, by name. */
  decks: PresetDeck[];
}

/**
 * A preset's options and the decks that use it, as the kept collection has them. A deck whose
 * preset is gone uses the Default preset (id 1), as Anki reads it (`buildExport` does the same).
 * Null when Anki has no such preset.
 */
export async function readAnkiPreset(db: SyncDb, presetId: number): Promise<AnkiPreset | null> {
  const row = await db.first<{ name: string; config: Uint8Array }>('SELECT name, config FROM deck_config WHERE id = ?', presetId);
  if (!row) return null;
  const c = readDeckConfig(row.config);
  const ids = new Set((await db.all<{ id: number }>('SELECT id FROM deck_config')).map((r) => Number(r.id)));
  // Anki's deck list leaves out the Default deck while it holds no cards, so this does too.
  const defaultEmpty = !(await db.first('SELECT 1 FROM cards WHERE did = 1 OR odid = 1 LIMIT 1'));
  const decks: PresetDeck[] = [];
  for (const d of await db.all<{ id: number; name: string; kind: Uint8Array }>('SELECT id, name, kind FROM decks NOT INDEXED')) {
    if (Number(d.id) === 1 && defaultEmpty) continue;
    const kind = readDeckKind(d.kind);
    if (!kind) continue;
    const uses = ids.has(kind.configId) ? kind.configId : 1;
    if (uses !== presetId) continue;
    const own: PresetDeck['own'] = {};
    if (kind.newLimit !== undefined) own.newPerDay = kind.newLimit;
    if (kind.reviewLimit !== undefined) own.reviewsPerDay = kind.reviewLimit;
    if (kind.desiredRetention !== undefined) own.desiredRetention = kind.desiredRetention;
    decks.push({ name: deckName(d.name), own });
  }
  decks.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return {
    id: presetId,
    name: row.name,
    options: {
      newPerDay: c.newPerDay,
      reviewsPerDay: c.reviewsPerDay,
      learnSteps: c.learnSteps,
      relearnSteps: c.relearnSteps,
      // Anki's defaults when the preset leaves them out.
      maxInterval: c.maxInterval || 36500,
      desiredRetention: c.desiredRetention ?? 0.9,
    },
    more: presetMoreOf(row.config),
    weights: c.weights,
    decks,
  };
}

/** A preset's other options (src/core/presetMore.ts), from its stored config, with Anki's defaults where it leaves one out. */
export function presetMoreOf(config: Uint8Array): PresetMore {
  const c = readDeckConfig(config);
  return {
    buryNew: c.buryNew, buryReviews: c.buryReviews, buryInterdayLearning: c.buryInterdayLearning,
    leechThreshold: c.leechThreshold, leechAction: c.leechAction,
    easyDays: easyDaysOf(c.easyDays),
    autoplay: c.autoplay, replayQuestion: c.replayQuestion, maxAnswerSecs: c.maxAnswerSecs, showTimer: c.showTimer, stopTimerOnAnswer: c.stopTimerOnAnswer,
    questionSecs: c.autoAdvance.questionSecs, answerSecs: c.autoAdvance.answerSecs,
    questionAction: c.autoAdvance.questionAction, answerAction: c.autoAdvance.answerAction, waitForAudio: c.autoAdvance.waitForAudio,
    newGatherPriority: c.newGatherPriority, newSortOrder: c.newSortOrder, newMix: c.newMix, interdayLearningMix: c.interdayLearningMix, reviewOrder: c.reviewOrder,
  };
}

/**
 * Sets the preset's other options that `change` names (Anki options' other groups), edited in place
 * as `setAnkiPresetOptions` does, and not written at all when nothing differs: a proto3 value at its default (false, 0) is left out, as Anki writes
 * it, and the two Anki keeps inverted (`disable_autoplay`, `skip_question_when_replaying_answer`) are
 * written that way round. False when Anki has no such preset.
 */
export async function setAnkiPresetMore(db: SyncDb, presetId: number, change: Partial<PresetMore>, now: Date): Promise<boolean> {
  const row = await db.first<{ config: Uint8Array }>('SELECT config FROM deck_config WHERE id = ?', presetId);
  if (!row) return false;
  const set: Record<number, Field[]> = {};
  const u = (v: number): Field[] => (v ? [{ wire: 0, value: BigInt(Math.round(v)) }] : []);
  const b = (on: boolean): Field[] => (on ? [{ wire: 0, value: 1n }] : []);
  const f = (v: number): Field[] => (v ? [floatField(v)] : []);
  const c = change;
  if (c.buryNew !== undefined) set[F.buryNew] = b(c.buryNew);
  if (c.buryReviews !== undefined) set[F.buryReviews] = b(c.buryReviews);
  if (c.buryInterdayLearning !== undefined) set[F.buryInterdayLearning] = b(c.buryInterdayLearning);
  if (c.leechThreshold !== undefined) set[F.leechThreshold] = u(c.leechThreshold);
  if (c.leechAction !== undefined) set[F.leechAction] = u(c.leechAction);
  if (c.easyDays !== undefined) set[F.easyDays] = [packedFloatsField(c.easyDays)];
  if (c.autoplay !== undefined) set[F.disableAutoplay] = b(!c.autoplay);
  if (c.replayQuestion !== undefined) set[F.skipQuestion] = b(!c.replayQuestion);
  if (c.maxAnswerSecs !== undefined) set[F.capAnswerSecs] = u(c.maxAnswerSecs);
  if (c.showTimer !== undefined) set[F.showTimer] = b(c.showTimer);
  if (c.stopTimerOnAnswer !== undefined) set[F.stopTimerOnAnswer] = b(c.stopTimerOnAnswer);
  if (c.questionSecs !== undefined) set[F.secondsToShowQuestion] = f(c.questionSecs);
  if (c.answerSecs !== undefined) set[F.secondsToShowAnswer] = f(c.answerSecs);
  if (c.questionAction !== undefined) set[F.questionAction] = u(c.questionAction);
  if (c.answerAction !== undefined) set[F.answerAction] = u(c.answerAction);
  if (c.waitForAudio !== undefined) set[F.waitForAudio] = b(c.waitForAudio);
  if (c.newGatherPriority !== undefined) set[F.newGatherPriority] = u(c.newGatherPriority);
  if (c.newSortOrder !== undefined) set[F.newSortOrder] = u(c.newSortOrder);
  if (c.newMix !== undefined) set[F.newMix] = u(c.newMix);
  if (c.interdayLearningMix !== undefined) set[F.interdayLearningMix] = u(c.interdayLearningMix);
  if (c.reviewOrder !== undefined) set[F.reviewOrder] = u(c.reviewOrder);
  const next = withFields(row.config, set);
  // Nothing that differs (the same order chosen again) leaves the preset as it is, unsent by a sync.
  if (next.length === row.config.length && next.every((b, i) => b === row.config[i])) return true;
  await writeConfig(db, presetId, next, now);
  return true;
}

/**
 * Sets a preset's daily limits, steps, maximum interval and desired retention. Only the options
 * that changed are rewritten, so a value Franki reads rounded (a step of a few seconds) keeps
 * Anki's own bits when it wasn't touched. False when Anki has no such preset.
 *
 * `onRetentionChange` runs when the retention changed, in the same transaction after the preset is
 * written, for what Anki writes into the cards then (`applyRetentionChange`, retentionWrites.ts).
 */
export async function setAnkiPresetOptions(
  db: SyncDb, presetId: number, options: PresetOptions, now: Date,
  hooks: { onRetentionChange?: () => Promise<void>; onStepsAdjusted?: (cards: number) => void } = {},
): Promise<boolean> {
  const current = await readAnkiPreset(db, presetId);
  if (!current) return false;
  const row = (await db.first<{ config: Uint8Array }>('SELECT config FROM deck_config WHERE id = ?', presetId))!;
  const was = current.options;
  const set: Record<number, Field[]> = {};
  const uintField = (v: number): Field[] => (v ? [{ wire: 0, value: BigInt(v) }] : []);
  const sameSteps = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-3);
  if (options.newPerDay !== was.newPerDay) set[F.newPerDay] = uintField(options.newPerDay);
  if (options.reviewsPerDay !== was.reviewsPerDay) set[F.reviewsPerDay] = uintField(options.reviewsPerDay);
  if (options.maxInterval !== was.maxInterval) set[F.maxInterval] = uintField(options.maxInterval);
  if (Math.abs(options.desiredRetention - was.desiredRetention) >= 1e-4) set[F.desiredRetention] = [floatField(options.desiredRetention)];
  if (!sameSteps(options.learnSteps, was.learnSteps)) set[F.learnSteps] = options.learnSteps.length ? [packedFloatsField(options.learnSteps)] : [];
  if (!sameSteps(options.relearnSteps, was.relearnSteps)) set[F.relearnSteps] = options.relearnSteps.length ? [packedFloatsField(options.relearnSteps)] : [];
  if (Object.keys(set).length === 0) return true;
  const next = withFields(row.config, set);
  await writeConfig(db, presetId, next, now, async () => {
    // As Anki's deck options do, a card partway through its steps keeps the step it had reached
    // (`adjust_remaining_steps_in_deck`), in every deck on the preset.
    if (set[F.learnSteps] || set[F.relearnSteps]) {
      const steps = (c: Uint8Array) => { const m = decodeMessage(c); return { learn: floats(m, F.learnSteps), relearn: floats(m, F.relearnSteps) }; };
      let adjusted = 0;
      for (const d of await db.all<{ id: number; kind: Uint8Array }>('SELECT id, kind FROM decks NOT INDEXED')) {
        if (readDeckKind(d.kind)?.configId === presetId) adjusted += await adjustRemainingSteps(db, Number(d.id), steps(row.config), steps(next), now);
      }
      hooks.onStepsAdjusted?.(adjusted);
    }
    if (set[F.desiredRetention]) await hooks.onRetentionChange?.();
  });
  return true;
}
