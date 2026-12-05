import { MAX_BUDGET_MINUTES, MAX_BUDGET_WEIGHT, type TimeBudget } from '../core/timeBudget';
import type { DeckSettings } from '../core/types';
import { utf8Decode, utf8Encode } from './protobuf';
import type { SyncDb } from './sync/collectionSync';
import { parseJson, stringifyJson } from './sync/json';
import { COL_MODIFIED_SQL } from './writeback';

/**
 * Franki's daily time budget (src/core/timeBudget.ts) kept in the Anki collection, so a sync carries it
 * and every device tunes the same decks to the same total. One config value, a JSON object with the total
 * and a deck's id to its weight (`{"minutes": 45, "decks": {"1794408857989": 2}}`; `"fit": "average"` beside the
 * total when it holds to the average of the days instead of every day, left out otherwise: an older app that
 * doesn't read it keeps every day under the total, the stricter way), which Anki keeps and
 * syncs without knowing it, as the progress gates and the daily goals are (progressGates.ts,
 * dailyGoals.ts). Keyed by id so renaming a deck keeps its place; an id whose deck is gone is ignored.
 * No value is no budget. Only the budget is kept here: each day's tuning is the phone's own (`goalTuned`),
 * and what it sets (a deck's own new limit) is kept where that setting always is.
 *
 * A deck is in the budget, or has a goal of its own, or a gate, never more than one: a deck in both a
 * budget and the daily goals (two devices changing it at once) reads as in the budget
 * (`withCollectionBudget`), the newer kind.
 */
export const TIME_BUDGET_KEY = 'frankiTimeBudget';

const isMinutes = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_BUDGET_MINUTES;
const isWeight = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_BUDGET_WEIGHT;

interface Stored {
  minutes: number;
  decks: Map<number, number>;
  fit?: 'average';
}

/** The budget in a config value, by deck id; undefined when there is none or its total isn't one. A weight that isn't one is dropped. */
export function budgetFromConfig(val: Uint8Array | string | null | undefined): Stored | undefined {
  if (val == null) return undefined;
  let parsed: unknown;
  try { parsed = parseJson(typeof val === 'string' ? val : utf8Decode(val)); } catch { return undefined; }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
  const { minutes, decks, fit } = parsed as { minutes?: unknown; decks?: unknown; fit?: unknown };
  if (!isMinutes(minutes)) return undefined;
  const out = new Map<number, number>();
  if (decks !== null && typeof decks === 'object' && !Array.isArray(decks)) {
    for (const [id, w] of Object.entries(decks)) {
      const n = Number(id);
      if (Number.isSafeInteger(n) && isWeight(w)) out.set(n, w);
    }
  }
  return { minutes, decks: out, ...(fit === 'average' ? { fit } : {}) };
}

/** The budget by deck name ("A::B"), for the decks the collection still has; undefined when there is none. */
export function timeBudgetByName(decks: { id: number; name: string }[], val: Uint8Array | string | null | undefined): TimeBudget | undefined {
  const stored = budgetFromConfig(val);
  if (!stored) return undefined;
  const byName = new Map<string, number>();
  for (const d of decks) {
    const w = stored.decks.get(Number(d.id));
    if (w !== undefined) byName.set(d.name, w);
  }
  return { minutes: stored.minutes, decks: byName, ...(stored.fit ? { fit: stored.fit } : {}) };
}

/**
 * The deck settings with the collection's budget applied: a deck Anki has takes its weight from there, or has
 * none. A deck in the budget has no goal of its own, whatever the phone kept.
 */
export function withCollectionBudget(local: Map<string, DeckSettings>, budget: TimeBudget | undefined, ankiDecks: Set<string>): Map<string, DeckSettings> {
  const settings = new Map(local);
  for (const [deck, s] of local) {
    if (ankiDecks.has(deck) && s.budgetWeight !== undefined && !budget?.decks.has(deck)) settings.set(deck, { ...s, budgetWeight: undefined });
  }
  if (budget) {
    for (const [deck, weight] of budget.decks) {
      if (ankiDecks.has(deck)) settings.set(deck, { ...settings.get(deck), budgetWeight: weight, dailyGoal: undefined, goalUnit: undefined, goalFit: undefined });
    }
  }
  return settings;
}

/**
 * Changes the budget in the kept collection: `change` is given the budget as it is (undefined for none) and
 * returns what it should be (undefined to remove it). It is the one place the value is read and written, under
 * the lock the caller holds, so a change to one deck's weight starts from the total as it is and can't put
 * back an old one. A deck named in the result that Anki doesn't have is left out; a total or a weight that
 * isn't one is refused (RangeError), before anything is written. A write is a config row with usn -1 and the
 * collection's modified stamp, without which a sync never sends it. Returns the budget as written.
 */
export async function changeAnkiTimeBudget(db: SyncDb, change: (current: TimeBudget | undefined) => TimeBudget | undefined, now: Date): Promise<TimeBudget | undefined> {
  const rows = (await db.all<{ id: number; name: string }>('SELECT id, name FROM decks NOT INDEXED')).map((r) => ({ id: Number(r.id), name: r.name.split('\x1f').join('::') }));
  const stored = await db.first<{ val: Uint8Array }>('SELECT val FROM config WHERE KEY = ?', TIME_BUDGET_KEY);
  const next = change(timeBudgetByName(rows, stored?.val));
  if (next && !isMinutes(next.minutes)) throw new RangeError(`Enter a whole number of minutes from 1 to ${MAX_BUDGET_MINUTES}.`);
  const ids = new Map(rows.map((r) => [r.name, r.id]));
  const decks = new Map<number, number>();
  for (const [deck, weight] of next?.decks ?? []) {
    if (!isWeight(weight)) throw new RangeError(`A weight is a whole number from 1 to ${MAX_BUDGET_WEIGHT}.`);
    const id = ids.get(deck);
    if (id !== undefined) decks.set(id, weight);
  }
  const written = next && { minutes: next.minutes, ...(next.fit === 'average' ? { fit: 'average' as const } : {}), decks: new Map(rows.filter((r) => decks.has(r.id)).map((r) => [r.name, decks.get(r.id)!] as [string, number])) };
  await db.transaction(async () => {
    if (!written) await db.run('DELETE FROM config WHERE KEY = ?', TIME_BUDGET_KEY);
    else {
      const value = stringifyJson({ minutes: written.minutes, ...(written.fit ? { fit: written.fit } : {}), decks: Object.fromEntries([...decks].sort(([a], [b]) => a - b).map(([id, w]) => [String(id), w])) });
      await db.run('INSERT OR REPLACE INTO config (KEY, usn, mtime_secs, val) VALUES (?, -1, ?, ?)', TIME_BUDGET_KEY, Math.floor(now.getTime() / 1000), utf8Encode(value));
    }
    await db.run(COL_MODIFIED_SQL, now.getTime());
  });
  return written;
}
