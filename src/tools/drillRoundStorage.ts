import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import { marked, mergeRounds, parseRounds, roundOf, withMarks, withRestored, withRight, withRound, withSorted, withSwapped, type CardRound, type CardRounds, type DrillMark } from './drillRound';
import type { DrillQuestion } from './skills';

/**
 * Each skill card's questions for the study day (drillRound.ts), kept in the documents folder: read
 * once, then held here, and every change is written straight back. A failed read or save only means a
 * card draws a fresh round, as it did before rounds were kept.
 */

const FILE = 'drill-rounds.json';

let rounds: CardRounds = {};
let loaded: Promise<void> | undefined;

/** Reads the file, once. Rounds made before it finishes are kept on top of what it holds. */
export function loadDrillRounds(): Promise<void> {
  loaded ??= readJsonSafely(Paths.document, FILE).then(
    (raw) => { rounds = mergeRounds(parseRounds(raw), rounds); },
    () => undefined,
  );
  return loaded;
}

function save(): void {
  void loadDrillRounds().then(() => {
    try { writeJsonSafely(Paths.document, FILE, rounds); } catch { /* Still held for this run. */ }
  });
}

/** The card's record for the day and step, if it has one. Empty until the file has been read. */
export const drillRoundFor = (cardId: string, day: string, stepId: string): CardRound | undefined => roundOf(rounds, cardId, day, stepId);

/** A round was drawn for the card: it's kept for the day, and saved. */
export function keepDrillRound(cardId: string, day: string, stepId: string, round: DrillQuestion[]): void {
  rounds = withRound(rounds, cardId, day, stepId, round);
  save();
}

/** The card's right answers were set: kept, and saved. */
export function keepDrillRight(cardId: string, right: string[]): void {
  const next = withRight(rounds, cardId, right);
  if (next === rounds) return; // not a skill card with a round today: nothing to keep
  rounds = next;
  save();
}

/** The card's round and right answers put back as they were before an answer, and whether its meanings had been sorted. */
export function restoreDrillRound(cardId: string, round: DrillQuestion[], right: string[], sorted: boolean): void {
  const next = withRestored(rounds, cardId, round, right, sorted);
  if (next === rounds) return;
  rounds = next;
  save();
}

/** The card's unrated marks and skips were set (none once it's rated): kept, and saved. */
export function keepDrillMarks(cardId: string, marks: DrillMark[], skipped: string[] = []): void {
  const next = withMarks(rounds, cardId, marks, skipped);
  if (next === rounds) return;
  rounds = next;
  save();
}

/** The card's meanings were sorted (contrastSort.ts), or it was rated since: kept, and saved. */
export function keepDrillSorted(cardId: string, sorted: boolean): void {
  const next = withSorted(rounds, cardId, sorted);
  if (next === rounds) return;
  rounds = next;
  save();
}

/** One question of the card marked right, or not after all. */
export const markDrillRight = (cardId: string, key: string, isRight: boolean): void => keepDrillRight(cardId, marked(drillRightOf(cardId), key, isRight));

/** One question of the card's round was swapped for another ("This sentence is odd", or its Undo): kept, and saved. */
export function keepDrillSwap(cardId: string, key: string, to: DrillQuestion): void {
  const next = withSwapped(rounds, cardId, key, to);
  if (next === rounds) return;
  rounds = next;
  save();
}

/** The card's right answers as they are now, to put back on an undo. */
export const drillRightOf = (cardId: string): string[] => rounds[cardId]?.right ?? [];

// Read at launch, so the first card of the day already knows the round it was given.
void loadDrillRounds();
