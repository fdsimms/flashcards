import type { RecordedChange } from '../anki/changeUndo';
import { nextCard, type Queue, type StudiedToday } from './queue';
import type { AnkiActionUndo } from '../anki/cardUndo';
import type { AnkiUndo } from '../anki/writeback';
import type { RatingValue } from './scheduler';
import type { Card, DeckParams } from './types';

/** Anki's "Maximum answer seconds" for a deck without a preset. */
const DEFAULT_MAX_ANSWER_SECS = 60;

/**
 * The time one answer records: how long the card was up, capped at the card's preset's "Maximum
 * answer seconds" as Anki's `Card.time_taken` caps it, so a phone put down mid-card doesn't count.
 * The review log, the deck's studied-today time and the session summary all use this.
 */
export function answerTimeMs(shownForMs: number, params: Pick<DeckParams, 'maxAnswerSecs'> | undefined): number {
  return Math.max(0, Math.min(shownForMs, (params?.maxAnswerSecs ?? DEFAULT_MAX_ANSWER_SECS) * 1000));
}

/**
 * A card's time while it's up, in laps. A skill drill starts a lap at each step (an answer shown, a
 * mark, the next question), so the maximum answer seconds caps each lap and not the whole drill:
 * a long drill worked through counts in full, and walking away costs one lap at most. A card that
 * isn't a drill is a single lap.
 */
export interface AnswerClock {
  /** When the lap running now started. */
  from: number;
  /** What the laps before it counted, each already capped. */
  ms: number;
}

export function startClock(now: number): AnswerClock {
  return { from: now, ms: 0 };
}

/** What the card has counted at `now`. */
export function clockMs(clock: AnswerClock, now: number, params: Pick<DeckParams, 'maxAnswerSecs'> | undefined): number {
  return clock.ms + answerTimeMs(now - clock.from, params);
}

/** Ends the lap running and starts the next. */
export function lapClock(clock: AnswerClock, now: number, params: Pick<DeckParams, 'maxAnswerSecs'> | undefined): AnswerClock {
  return { from: now, ms: clockMs(clock, now, params) };
}

/**
 * Bookkeeping for one review session, kept out of the screen so it can be tested: today's counts
 * as answers are given and taken back, and which card to show after an undo.
 */

/**
 * Today's counts after an answer (`delta` 1) or its undo (-1) on a card in `deck`, by what the
 * answer used of the limits (`AnswerRecord.counts`, from `answerCounts`): the same rule `studiedToday`
 * counts by, so an undo takes back exactly what the answer added.
 */
export function bumpStudied(
  studied: Map<string, StudiedToday>,
  deck: string,
  kind: 'new' | 'review' | null,
  delta: 1 | -1,
): Map<string, StudiedToday> {
  if (!kind) return studied;
  const out = new Map(studied);
  const s = out.get(deck) ?? { introduced: 0, reviewed: 0 };
  out.set(deck, {
    introduced: Math.max(0, s.introduced + (kind === 'new' ? delta : 0)),
    reviewed: Math.max(0, s.reviewed + (kind === 'review' ? delta : 0)),
  });
  return out;
}

/** One answer, enough to take it back. */
export interface AnswerRecord {
  /** The card as it was before the answer. */
  before: Card;
  /** The review log row the answer wrote. Set once the answer is written, which Review does behind showing the next card. */
  reviewId?: number;
  /** The card's own deck (not the one being studied, which may be its parent). */
  deck: string;
  /** What undoes the answer in the kept Anki collection, when the card is from one. Set with `reviewId`. */
  anki?: AnkiUndo;
  /** The rating given, and how long the card was on screen before it, for the session's summary. */
  rating: RatingValue;
  takenMs: number;
  /** Siblings the answer buried (`siblingsToBury`), as they were before: undo puts them back. */
  buried: Card[];
  /** The note the answer tagged as a leech: undo takes the tag back off, leaving anything edited since (a hint). */
  leechNoteId?: string;
  /** An answer in a filtered deck that only previews. */
  preview?: boolean;
  /** What the answer used of today's limits (`answerCounts`), worked out once, so undo takes back the same. */
  counts: 'new' | 'review' | null;
  /** What went wrong, chosen from Again's menu (misses.ts), for the session end's list of misses. */
  miss?: string;
  /** FSRS's chance of recalling the card at the moment of the answer (`retrievability`). Only a review card has one: a new, learning or relearning card is left unset. */
  recall?: number;
}

/**
 * Something Review's menu did to cards, enough to take it back (`undoCardAction`, src/anki/cardUndo.ts).
 * `state` is a bury, suspend or flag; `schedule` is Set Due Date or Forget, which change the schedule too.
 * `change` is a note saved or deleted from Review's note editor, which the app's Undo takes back
 * (`change`, src/anki/changeUndo.ts; `before` is empty).
 */
export interface CardAction {
  kind: 'state' | 'schedule' | 'change';
  /** A note saved or deleted in the note editor, for `change`. */
  change?: RecordedChange;
  /** The change deleted the note, so an answer to one of its cards can't be undone unless it is. */
  noteDeleted?: boolean;
  /** What was done, as the undo offer says it ("Suspended card \"el carrazo\""). */
  label: string;
  /** The cards as they were before. */
  before: Card[];
  /** What undoes it in the kept Anki collection, when it changed cards there. */
  anki?: AnkiActionUndo;
  /** How many answers stood in the session's history when it was done: an answer given after it is undone first. */
  afterAnswers: number;
}

/**
 * Which comes off first when Undo is tapped: the latest menu action or the latest answer, as Anki's
 * undo takes back the latest thing done whichever kind it was. `answers` is how many answers
 * stand in the history. Null when there's nothing to undo.
 */
export function nextUndo(answers: number, actions: readonly CardAction[]): 'action' | 'answer' | null {
  const last = actions[actions.length - 1];
  if (last && last.afterAnswers >= answers) return 'action';
  if (answers > 0) return 'answer';
  return last ? 'action' : null;
}

/**
 * A card as it was before a menu action (`before`), put over the card as it is now (`live`): the
 * fields the action can change go back, and the rest stays as it is now. A bury, suspend or flag
 * changes only the card's state; Set Due Date and Forget change its schedule and bring it home too.
 */
export function restoreCard(live: Card, before: Card, kind: 'state' | 'schedule'): Card {
  const state = { ...live, suspended: before.suspended, buriedAt: before.buriedAt, flag: before.flag, ankiMod: before.ankiMod };
  if (kind === 'state') return state;
  return {
    ...state, sched: before.sched, position: before.position,
    filteredDeck: before.filteredDeck, filteredDue: before.filteredDue, previewDue: before.previewDue,
  };
}

/**
 * Anki's session time limit (its timebox, Preferences, Review): reached once `limitSecs` have
 * passed since the stretch started at `startMs`. Anki checks it after each answer. Never reached
 * with no limit (0, Anki's default).
 */
export function timeboxReached(startMs: number, nowMs: number, limitSecs: number | undefined): boolean {
  return !!limitSecs && limitSecs > 0 && nowMs - startMs >= limitSecs * 1000;
}

/** What the time limit alert says: "You studied 34 cards in 15 minutes." */
export function timeboxMessage(cards: number, ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60000));
  return `You studied ${cards} ${cards === 1 ? 'card' : 'cards'} in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
}

/**
 * The answer timer's reading, as Anki's reviewer shows it: the seconds the card has counted
 * (`clockMs`), stopped at the preset's maximum answer seconds (`capped` then, which Anki shows in
 * red; a drill's next step starts it again), and held at the moment the answer was shown when the
 * preset says to stop it then.
 */
export function answerTimer(
  clock: AnswerClock, nowMs: number, revealedAtMs: number | undefined,
  params: Pick<DeckParams, 'maxAnswerSecs' | 'stopTimerOnAnswer'> | undefined,
): { secs: number; capped: boolean } {
  const until = params?.stopTimerOnAnswer && revealedAtMs !== undefined ? Math.min(nowMs, revealedAtMs) : nowMs;
  const max = params?.maxAnswerSecs ?? DEFAULT_MAX_ANSWER_SECS;
  return { secs: Math.floor(clockMs(clock, until, params) / 1000), capped: until - clock.from >= max * 1000 };
}

/** "0:07", "1:00": minutes and seconds. */
export function clockText(secs: number): string {
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
}

/** How far through the session is: answers given over those plus the cards still queued. */
export function sessionProgress(answered: number, remaining: number): number {
  const total = answered + remaining;
  return total > 0 ? answered / total : 0;
}

export interface SessionSummary {
  answered: number;
  /** Answers that were Again. */
  again: number;
  takenMs: number;
}

/** What to say when the session ends, from the answers still standing (an undone one isn't in `history`). */
export function sessionSummary(history: AnswerRecord[]): SessionSummary {
  return {
    answered: history.length,
    again: history.filter((a) => a.rating === 1).length,
    takenMs: history.reduce((sum, a) => sum + a.takenMs, 0),
  };
}

/** The fewest reviews with a prediction before the session end compares recall to it; fewer is mostly chance. */
export const MIN_RECALL_REVIEWS = 30;

export interface RecallVsExpected {
  /** Reviews answered that had a prediction. */
  reviews: number;
  /** The share of them not answered Again, 0 to 1. */
  recalled: number;
  /** The mean of FSRS's predicted chance of recall for them, 0 to 1. */
  expected: number;
}

/**
 * How the session's reviews went against what FSRS predicted for them. Only answers carrying a
 * `recall` count (a review card's first answer; once it lapses it is relearning and carries none),
 * and previews don't. Undefined under `MIN_RECALL_REVIEWS`, where the gap is noise.
 */
export function recallVsExpected(history: AnswerRecord[]): RecallVsExpected | undefined {
  const rated = history.filter((a) => a.recall !== undefined && !a.preview);
  if (rated.length < MIN_RECALL_REVIEWS) return undefined;
  return {
    reviews: rated.length,
    recalled: rated.filter((a) => a.rating > 1).length / rated.length,
    expected: rated.reduce((sum, a) => sum + (a.recall ?? 0), 0) / rated.length,
  };
}

/** How far a card has to be dragged sideways, in points, for letting go to answer it. */
export const SWIPE_DISTANCE = 110;
/** A quick flick (points per millisecond) needs only this much distance. */
const FLICK_VELOCITY = 0.8;
const FLICK_DISTANCE = 40;

/**
 * The rating a sideways drag means when let go: right is Good, left is Again. Null when it's too
 * short to count, or when that rating isn't one of the answer buttons shown, so a swipe never
 * gives an answer the buttons wouldn't.
 */
export function swipeRating(dx: number, vx: number, shown: RatingValue[]): RatingValue | null {
  const far = Math.abs(dx) >= SWIPE_DISTANCE || (Math.abs(dx) >= FLICK_DISTANCE && Math.abs(vx) >= FLICK_VELOCITY && Math.sign(vx) === Math.sign(dx));
  if (!far) return null;
  const rating: RatingValue = dx > 0 ? 3 : 1;
  return shown.includes(rating) ? rating : null;
}

/**
 * The card to show: the one just brought back by an undo when it's in the queue, as Anki does,
 * else the queue's next.
 */
export function currentCard(queue: Queue, preferId?: string): Card | undefined {
  if (preferId) {
    const preferred = queue.order.find((c) => c.id === preferId);
    if (preferred) return preferred;
  }
  return nextCard(queue);
}

/**
 * `next`, a queue built again during a session (an undo, an edit, its mixed stretch run out:
 * sessionQueue.ts), with its mixed stretch (`Queue.main`) in the order `prev`, the queue before it,
 * had it in. The mix (`intersperse`, order.ts) spaces new cards by how many cards are left: rebuilt each time,
 * the card on top is a new one only once fewer reviews are left than new cards, so 150 reviews
 * came before the first new card. Anki builds the queue once and takes cards off it; this gives
 * the same: a card still queued keeps its place, one that left (answered, buried, held) is dropped,
 * and one that wasn't queued before (an undone answer, a card come due, extra new cards from Custom
 * Study) goes after the card before it in the rebuilt order, or first when it has none. The learning
 * steps around the mixed stretch are timed, so they come from `next` as they are. `carry` keeps a queued card
 * the rebuild left out only because the answer used up a limit (a new card answered takes review room): Anki
 * builds the queue once, so a card already in it stays, and `upNext` has already shown it.
 */
export function keepSessionOrder(prev: Queue | undefined, next: Queue, carry?: (card: Card) => Card | undefined): Queue {
  if (!prev || !prev.main.length) return next;
  const nextById = new Map(next.main.map((c) => [c.id, c]));
  // A card the rebuild left out only because an answer used up its limit (a new card answered takes review room) is still
  // in the session, as in Anki, which builds the queue once. `carry` says which of the cards that went are such a card.
  const carried = carry ? prev.main.filter((c) => !nextById.has(c.id)).map((c) => carry(c)).filter((c): c is Card => !!c) : [];
  if (!next.main.length && !carried.length) return next;
  // The cards as `next` has them (an answer or an edit changed some), in `prev`'s places.
  const kept = prev.main.flatMap((c) => nextById.get(c.id) ?? carried.find((k) => k.id === c.id) ?? []);
  if (!kept.length) return next;
  let main = kept;
  if (kept.length < next.main.length + carried.length) {
    const placed = new Set(kept.map((c) => c.id));
    main = [...kept];
    next.main.forEach((c, i) => {
      if (placed.has(c.id)) return;
      const before = i > 0 ? main.findIndex((m) => m.id === next.main[i - 1].id) : -1;
      main.splice(before + 1, 0, c);
    });
  }
  // Where the stretch sits in `order`: where the rebuild's starts, else (it holds nothing now) before the learning steps the earlier queue had after its own.
  const tail = new Set(prev.order.slice(prev.order.indexOf(prev.main[0]) + prev.main.length).map((c) => c.id));
  const found = next.order.findIndex((c) => tail.has(c.id));
  const start = next.main.length ? next.order.indexOf(next.main[0]) : found < 0 ? next.order.length : found;
  const lastKept = next.main.length ? next.main.length : 0;
  const fresh = carried.filter((c) => c.sched.state === 0);
  return {
    ...next, main,
    due: [...next.due, ...carried.filter((c) => c.sched.state !== 0)], fresh: [...next.fresh, ...fresh],
    order: [...next.order.slice(0, start), ...main, ...next.order.slice(start + lastKept)],
  };
}

/**
 * The card most likely shown after `current` is answered: the queue's next card besides it and
 * those the answer will leave out of the rebuilt queue (`leavesOut`: siblings it buries, lookalikes
 * it holds back). Review loads its page ahead, and once the answer is given shows it before the
 * queue is rebuilt, holding it there (`preferId`) so the rebuilt queue can't swap it. Undefined when
 * nothing else is queued: the card may come straight back, or the session end.
 */
export function upNext(queue: Queue, current: Card | undefined, leavesOut?: (card: Card) => boolean): Card | undefined {
  return queue.order.find((c) => c.id !== current?.id && !leavesOut?.(c));
}
