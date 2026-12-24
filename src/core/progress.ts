import type { Card, ReviewLogEntry } from './types';

/**
 * What the progress gate counts: cards that are still in progress, the way WaniKani counts its
 * Apprentice items. WaniKani's Guru stage means "next review a week away", so here a card has made
 * it once FSRS has scheduled its next review a week or more out. Until then (still in learning,
 * relearning after a lapse, or reviewing at intervals under a week) it counts against the cap.
 *
 * Measured on the card's FSRS interval, not by counting correct answers: FSRS spaces reviews out
 * much faster than WaniKani's fixed 4h / 8h / 1d / 2d, so "four right in a row" took weeks here
 * and held cards against the cap long after they were known. A lapse shortens the interval, so a
 * forgotten card counts again until it's back to a week.
 */

/** The largest cap a gate can have (the MCP's `MAX_GATE_CAP` in server/mcp/franki_mcp/tools.py is the same number). */
export const MAX_GATE_CAP = 5000;

/** A card whose next review is at least this many days out is no longer in progress (WaniKani's Guru interval). */
export const GURU_INTERVAL_DAYS = 7;

/** Started, and not yet scheduled a week or more out. New cards don't count until they're met. */
export function isInProgress(card: { sched: Pick<Card['sched'], 'state' | 'scheduledDays'> }): boolean {
  if (card.sched.state === 0) return false;
  return !(card.sched.state === 2 && card.sched.scheduledDays >= GURU_INTERVAL_DAYS);
}

/** Started and past the progress gate's line: a Review scheduled `GURU_INTERVAL_DAYS` or more out. What a skill's words must be before its drill asks about them. */
export function isSettled(card: { sched: Pick<Card['sched'], 'state' | 'scheduledDays'> }): boolean {
  return card.sched.state !== 0 && !isInProgress(card);
}

/**
 * The notes a drill may ask about: one of their cards has been answered, and that card is still in play. A suspended
 * card doesn't count, so suspending a word takes it out of drills.
 */
export function studiedNoteIds(cards: Iterable<{ noteId: string; suspended?: boolean; retired?: boolean; sched: { state: number } }>): Set<string> {
  const out = new Set<string>();
  for (const c of cards) if (c.sched.state !== 0 && !c.suspended && !c.retired) out.add(c.noteId);
  return out;
}

/**
 * How far out a word's next review is before a sentence can use it (a grammar point's card, a sentence frame, a unit
 * check): less than a settled word's week. A course unit's grammar waits for five such words, and at a week its last
 * card started two weeks after the unit's words did, with no better answers for the wait (seen in `npm run sim`).
 */
export const SENTENCE_WORD_DAYS = 4;

/** Whether a word's card is known well enough for a sentence to use the word: a Review `SENTENCE_WORD_DAYS` or more out. */
export function fitsSentences(card: { sched: Pick<Card['sched'], 'state' | 'scheduledDays'> }): boolean {
  return card.sched.state === 2 && card.sched.scheduledDays >= SENTENCE_WORD_DAYS;
}

/**
 * The days between an answer and its due date that say it settled the card, for a log that keeps no interval: a due
 * date is the same clock time a whole number of days on, an hour nearer across a change of clocks.
 */
export const SETTLED_LOG_DAYS = GURU_INTERVAL_DAYS - 0.1;

/**
 * The ids of the cards an answer in Franki's own log has settled since they were last new: an answer to a new card
 * after that means the card was forgotten on purpose (Forget), which starts it over.
 */
export function settledInLog(reviews: Iterable<Pick<ReviewLogEntry, 'cardId' | 'state' | 'reviewedAt' | 'due'>>): Set<string> {
  const settled = new Map<string, string>();
  const started = new Map<string, string>();
  const latest = (of: Map<string, string>, id: string, at: string) => { if (at > (of.get(id) ?? '')) of.set(id, at); };
  for (const r of reviews) {
    if (Date.parse(r.due) - Date.parse(r.reviewedAt) >= SETTLED_LOG_DAYS * 86_400_000) latest(settled, r.cardId, r.reviewedAt);
    if (r.state === 0) latest(started, r.cardId, r.reviewedAt);
  }
  return new Set([...settled].filter(([id, at]) => at >= (started.get(id) ?? '')).map(([id]) => id));
}

/**
 * The ids of the cards settled at least once (`hasSettled`). Anki's log (`anki`, Anki's card ids) decides for a card that
 * is in the kept collection, since it holds every device's answers; Franki's own (`franki`) for the rest, and for every
 * card when no collection is kept (`anki` undefined).
 */
export function settledOnce(cards: readonly Pick<Card, 'id' | 'ankiId'>[], franki: ReadonlySet<string>, anki: ReadonlySet<string> | undefined): Set<string> {
  return new Set(cards.filter((c) => (c.ankiId && anki ? anki.has(c.ankiId) : franki.has(c.id))).map((c) => c.id));
}

/**
 * Settled now, or at some time before (`once`, `settledOnce`): a word forgotten since was still learned, so what it
 * finished stays finished, as a kanji that slips below Guru keeps its WaniKani level. A card that is new again (Forget)
 * starts over.
 */
export function hasSettled(card: Pick<Card, 'id'> & { sched: Pick<Card['sched'], 'state' | 'scheduledDays'> }, once: ReadonlySet<string>): boolean {
  return isSettled(card) || (card.sched.state !== 0 && once.has(card.id));
}

/**
 * The cap typed on Deck options, or why it can't be used. Refused inline, never quietly changed
 * into some other number.
 */
export function parseGateCap(text: string): { cap: number } | { error: string } {
  const t = text.trim();
  const cap = Number(t);
  if (!/^\d+$/.test(t) || cap < 1 || cap > MAX_GATE_CAP) return { error: `Enter a whole number from 1 to ${MAX_GATE_CAP}.` };
  return { cap };
}
