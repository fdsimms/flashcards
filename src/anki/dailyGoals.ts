import { MAX_DAILY_GOAL, MAX_DAILY_MINUTES, type GoalUnit } from '../core/dailyGoal';
import type { DeckSettings } from '../core/types';
import { deckNumbersByName, deckNumbersFromConfig, setAnkiDeckNumber } from './progressGates';
import type { SyncDb } from './sync/collectionSync';

/**
 * Franki's daily goals (`DeckSettings.dailyGoal`, src/core/dailyGoal.ts) kept in the Anki
 * collection, so a sync carries them and every device running Franki tunes a deck to the same
 * goal. One config value, a JSON object from a deck's id to its goal (`{"1794408857989": 120}`),
 * kept and read exactly as the progress gates are (progressGates.ts). Anki keeps the key without
 * knowing it. Only the goal is kept here: each day's tuning is the phone's own (`goalTuned`), and
 * what it sets (a gate's cap, a deck's own new limit) is kept where that setting always is.
 *
 * A goal in minutes (`DeckSettings.goalUnit`) is its own config value, `frankiDailyGoalMinutes`, in the same
 * shape, rather than a unit beside the number: an older Franki or MCP that reads only `frankiDailyGoals`
 * then never takes 20 minutes for 20 cards, and just leaves that deck untuned. A deck has a goal in one of
 * the two (`setAnkiDailyGoal` removes it from the other). Both present, which two devices changing the unit
 * at once can leave after a sync, reads as minutes, the newer kind. A goal that holds to the average of the
 * days rather than every day (`DeckSettings.goalFit`) is marked in a third value, `frankiDailyGoalAverage`.
 */
export const DAILY_GOALS_KEY = 'frankiDailyGoals';
export const DAILY_GOAL_MINUTES_KEY = 'frankiDailyGoalMinutes';
/**
 * The decks whose goal holds to the average of the next 30 days instead of every day (`DeckSettings.goalFit`),
 * in the same shape with 1 for each. Its own value, so an older Franki or MCP that doesn't read it keeps the deck
 * to the stricter goal, never a looser one.
 */
export const DAILY_GOAL_AVERAGE_KEY = 'frankiDailyGoalAverage';

/**
 * What each deck's goal replaced (`DeckSettings.goalReplaced`), kept beside the goals the same way, so
 * whichever device turns a goal off puts back the value from before it: each device tunes the deck, and
 * one tuning after another only ever sees the value the goal set. A deck's number is that value, or
 * `NO_OWN_VALUE` where the deck had none of its own (no Anki limit of its own; a gate always has a cap).
 */
export const GOAL_REPLACED_KEY = 'frankiGoalReplaced';
export const NO_OWN_VALUE = -1;

const isGoal = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_DAILY_GOAL;

const isMinutes = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_DAILY_MINUTES;

const isAverage = (v: unknown): v is number => v === 1;

const isReplaced = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= NO_OWN_VALUE;

/** What each deck's goal replaced, by deck name, with `NO_OWN_VALUE` read as null. */
export function goalReplacedByName(decks: { id: number; name: string }[], val: Uint8Array | string | null | undefined): Map<string, number | null> {
  return new Map([...deckNumbersByName(decks, deckNumbersFromConfig(val, isReplaced))].map(([deck, v]) => [deck, v === NO_OWN_VALUE ? null : v]));
}

/** Sets or, with undefined, removes what a deck's goal replaced (null: none of its own). False when Anki has no deck by that name. */
export function setAnkiGoalReplaced(db: SyncDb, deck: string, value: number | null | undefined, now: Date): Promise<boolean> {
  return setAnkiDeckNumber(db, GOAL_REPLACED_KEY, deck, value === null ? NO_OWN_VALUE : value, isReplaced, 'A value a goal replaced is a whole number of 0 or more.', now);
}

/** The goals by deck name ("A::B"), for the decks the collection still has. */
export function dailyGoalsByName(decks: { id: number; name: string }[], val: Uint8Array | string | null | undefined): Map<string, number> {
  return deckNumbersByName(decks, deckNumbersFromConfig(val, isGoal));
}

/** The decks whose goal holds to the average, by deck name ("A::B"), for the decks the collection still has. */
export function dailyGoalAverageDecks(decks: { id: number; name: string }[], val: Uint8Array | string | null | undefined): Set<string> {
  return new Set(deckNumbersByName(decks, deckNumbersFromConfig(val, isAverage)).keys());
}

/** Marks or, with false, unmarks a deck's goal as holding to the average. False when Anki has no deck by that name. */
export function setAnkiGoalAverage(db: SyncDb, deck: string, average: boolean, now: Date): Promise<boolean> {
  return setAnkiDeckNumber(db, DAILY_GOAL_AVERAGE_KEY, deck, average ? 1 : undefined, isAverage, 'A goal holds to the average or to every day.', now);
}

/** The goals in minutes by deck name ("A::B"), for the decks the collection still has. */
export function dailyGoalMinutesByName(decks: { id: number; name: string }[], val: Uint8Array | string | null | undefined): Map<string, number> {
  return deckNumbersByName(decks, deckNumbersFromConfig(val, isMinutes));
}

/**
 * The deck settings with the collection's goals, and what they replaced, applied: a deck Anki has
 * takes both from there, or has neither.
 */
export function withCollectionGoals(local: Map<string, DeckSettings>, goals: Map<string, number>, minutes: Map<string, number>, average: Set<string>, replaced: Map<string, number | null>, ankiDecks: Set<string>): Map<string, DeckSettings> {
  const settings = new Map(local);
  for (const [deck, s] of local) {
    if (!ankiDecks.has(deck)) continue;
    if (s.dailyGoal !== undefined && !goals.has(deck) && !minutes.has(deck)) settings.set(deck, { ...settings.get(deck), dailyGoal: undefined, goalUnit: undefined });
    // One kept on the phone before it moved here stays while the deck has its goal (the next save moves it);
    // with the goal off, from any device, it has been put back already.
    if (s.goalReplaced !== undefined && !replaced.has(deck) && !goals.has(deck)) settings.set(deck, { ...settings.get(deck), goalReplaced: undefined });
  }
  for (const [deck, goal] of goals) settings.set(deck, { ...settings.get(deck), dailyGoal: goal, goalUnit: undefined });
  for (const [deck, goal] of minutes) settings.set(deck, { ...settings.get(deck), dailyGoal: goal, goalUnit: 'minutes' });
  for (const [deck, value] of replaced) settings.set(deck, { ...settings.get(deck), goalReplaced: value });
  // Which way a goal holds is the collection's too: a deck Anki has is on the average only while it has a goal and is marked.
  for (const [deck, s] of [...settings]) {
    if (!ankiDecks.has(deck)) continue;
    const fit = s.dailyGoal !== undefined && average.has(deck) ? 'average' : undefined;
    if (s.goalFit !== fit) settings.set(deck, { ...s, goalFit: fit });
  }
  return settings;
}

/**
 * Sets or, with none, removes a deck's goal in the kept collection, in the config value for its unit and
 * out of the other one. False when Anki has no deck by that name.
 */
export async function setAnkiDailyGoal(db: SyncDb, deck: string, goal: number | undefined, unit: GoalUnit, now: Date): Promise<boolean> {
  const cards = unit === 'cards' ? goal : undefined;
  const minutes = unit === 'minutes' ? goal : undefined;
  // Refused before anything is written, so a goal out of range for its unit can't leave the deck with its old one gone.
  if (cards !== undefined && !isGoal(cards)) throw new RangeError(`Enter a whole number from 1 to ${MAX_DAILY_GOAL}.`);
  if (minutes !== undefined && !isMinutes(minutes)) throw new RangeError(`Enter a whole number of minutes from 1 to ${MAX_DAILY_MINUTES}.`);
  // The other one first: a failure after it leaves the deck with no goal, never a goal in two units.
  if (unit === 'minutes') {
    if (!(await setAnkiDeckNumber(db, DAILY_GOALS_KEY, deck, cards, isGoal, `Enter a whole number from 1 to ${MAX_DAILY_GOAL}.`, now))) return false;
    return setAnkiDeckNumber(db, DAILY_GOAL_MINUTES_KEY, deck, minutes, isMinutes, `Enter a whole number of minutes from 1 to ${MAX_DAILY_MINUTES}.`, now);
  }
  if (!(await setAnkiDeckNumber(db, DAILY_GOAL_MINUTES_KEY, deck, minutes, isMinutes, `Enter a whole number of minutes from 1 to ${MAX_DAILY_MINUTES}.`, now))) return false;
  return setAnkiDeckNumber(db, DAILY_GOALS_KEY, deck, cards, isGoal, `Enter a whole number from 1 to ${MAX_DAILY_GOAL}.`, now);
}
