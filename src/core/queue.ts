import { nextStudyDayStart, studyDayKey, studyDayStart } from './day';
import { skillCardIds } from './skillTag';
import { answersFrom, type RevlogRow } from './stats';
import type { BurySettings, Card, Note, ReviewLogEntry } from './types';

export interface QueueOptions {
  /** The hour the study day starts (`DAY_STARTS_AT_HOUR`). */
  dayStartsAtHour: number;
  now?: Date;
}

export interface Queue {
  /** Cards due: learning (including within the learn-ahead limit) and reviews. */
  due: Card[];
  /** New cards. */
  fresh: Card[];
  /** All of them, in the order they come up (`treeQueue`). */
  order: Card[];
  /**
   * The stretch of `order` where reviews, day-long learning and new cards are mixed (the preset's
   * mix options): `order` less the learning steps due now before it and those within the learn-ahead
   * limit after it. `keepSessionOrder` (session.ts) holds it steady across rebuilds.
   */
  main: Card[];
  /**
   * Today's learning steps due past the learn-ahead limit: not in `order` yet, but they come up later
   * in the session (`presentSession`, sessionQueue.ts). Left out by a queue that doesn't say.
   */
  later?: Card[];
}

const dueCache = new WeakMap<Card['sched'], { due: string; ms: number }>();
/**
 * When the card is due, in milliseconds. The queue reads every card's due on each build (the deck
 * list's and Review's), so each schedule's parse is kept, and redone only if its `due` has changed.
 */
export function dueMs(c: Card): number {
  const hit = dueCache.get(c.sched);
  if (hit && hit.due === c.sched.due) return hit.ms;
  const ms = new Date(c.sched.due).getTime();
  dueCache.set(c.sched, { due: c.sched.due, ms });
  return ms;
}

/**
 * Whether a card that has been studied is due now.
 *
 * A Review card is due for its whole study day, as in Anki: its due instant carries the time of
 * day it was last answered, so read as an instant, a card answered at 9 PM yesterday with a
 * one-day interval would stay hidden until 9 PM today. A Learning or Relearning card is due at
 * its exact instant, since its steps are minutes apart.
 *
 * `dayEnd` is `nextStudyDayStart(now, dayStartsAtHour)` in milliseconds, worked out once by a caller
 * that checks every card, rather than once per card.
 */
export function isDue(card: Card, now: Date, dayStartsAtHour: number, dayEnd?: number): boolean {
  if (card.sched.state === 0) return false;
  const due = dueMs(card);
  if (card.sched.state === 2) return due < (dayEnd ?? nextStudyDayStart(now, dayStartsAtHour).getTime());
  return due <= now.getTime();
}

export const isLearning = (c: Card) => c.sched.state === 1 || c.sched.state === 3;

/** When a learning step comes up: its due, or for a card being previewed in a filtered deck (Anki's queue 4), its preview time. */
export function shownAtMs(c: Card): number {
  return c.previewDue ? new Date(c.previewDue).getTime() : dueMs(c);
}

/**
 * Whether a card is one of today's learning steps, which the queue shows by the clock rather than in
 * its mixed stretch: a step within the day due before the study day ends, or a card being previewed
 * whose preview time comes today. `dayEnd` is `nextStudyDayStart` in milliseconds, for a caller
 * that checks every card.
 */
export function isTodaysStep(card: Card, now: Date, dayStartsAtHour: number, dayEnd?: number): boolean {
  const end = dayEnd ?? nextStudyDayStart(now, dayStartsAtHour).getTime();
  if (card.previewDue) return shownAtMs(card) < end;
  return isLearning(card) && !isInterdayLearning(card, dayStartsAtHour) && dueMs(card) < end;
}

/**
 * Today's learning steps as the queue presents them, as Anki does: those due now come first, those
 * within the learn-ahead limit after the mixed stretch, and the rest wait for their time. Each part
 * has a card already answered before ahead of one never answered, then the earliest first.
 */
export function splitSteps(steps: readonly Card[], now: Date, learnAheadMinutes = 0): { now: Card[]; ahead: Card[]; later: Card[] } {
  const at = now.getTime();
  const until = at + learnAheadMinutes * 60000;
  // Two steps due the same millisecond (a test's clock, or cards changed together) go by id, so a queue built
  // from every card and one kept across answers (sessionQueue.ts) put them in the same order.
  const order = (a: Card, b: Card) => Number(a.sched.reps === 0) - Number(b.sched.reps === 0) || shownAtMs(a) - shownAtMs(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return {
    now: steps.filter((c) => shownAtMs(c) <= at).sort(order),
    ahead: steps.filter((c) => shownAtMs(c) > at && shownAtMs(c) <= until).sort(order),
    later: steps.filter((c) => shownAtMs(c) > until).sort(order),
  };
}

/** The queue's due cards split as Anki's counts show them: learning (steps, including a card just missed) and reviews. */
export function dueCounts(queue: Pick<Queue, 'due'>): { learning: number; reviews: number } {
  const learning = queue.due.filter(isLearning).length;
  return { learning, reviews: queue.due.length - learning };
}

/**
 * The header's counts for the moment after an answer, before the queue is brought up to date with it
 * (once the next card is drawn, Review's `settling`): the queue as it was, without the answered card
 * and the siblings it buried, and with the card back in if it is now a learning step due within the
 * learn-ahead window (what `treeQueue` gathers as learning), so a missed card's "again" doesn't tick
 * up a beat late. The updated queue replaces this, so a case it can't know (a filtered deck's
 * preview, a card the answer held back) only shows for that beat.
 */
export function countsAfterAnswer(queue: Pick<Queue, 'due' | 'fresh'>, answered: Card, after: Card, buried: Card[], now: Date, learnAheadMinutes: number): Pick<Queue, 'due' | 'fresh'> {
  const gone = new Set([answered.id, ...buried.map((c) => c.id)]);
  const due = queue.due.filter((c) => !gone.has(c.id));
  if (isLearning(after) && !after.suspended && !after.retired && dueMs(after) <= now.getTime() + learnAheadMinutes * 60000) due.push(after);
  return { due, fresh: queue.fresh.filter((c) => !gone.has(c.id)) };
}

/**
 * Which of the review screen's three counts (due, again, new) a card is in: the same split as
 * `dueCounts` and `queue.fresh`, so the count underlined is the one the card was counted in.
 */
export function countKind(card: Card): 'due' | 'again' | 'new' {
  if (card.sched.state === 0) return 'new';
  return isLearning(card) ? 'again' : 'due';
}

/** A learning card on a step of a day or more (Anki's queue 3): it's due on a later study day than its last answer. */
export function isInterdayLearning(card: Card, dayStartsAtHour: number): boolean {
  if (!isLearning(card) || !card.sched.lastReview) return false;
  return studyDayKey(new Date(card.sched.due), dayStartsAtHour) > studyDayKey(new Date(card.sched.lastReview), dayStartsAtHour);
}

/**
 * What answering `card` uses of today's limits, as Anki counts it: a new card's first answer is a
 * new card studied, and an answer to a review or a day-long learning card (Anki's queues 2 and 3)
 * is a review. Learning steps within the day use nothing.
 */
export function studiedKind(card: Card, dayStartsAtHour: number): 'new' | 'review' | null {
  if (card.sched.state === 0) return 'new';
  if (card.sched.state === 2 || isInterdayLearning(card, dayStartsAtHour)) return 'review';
  return null;
}

/**
 * What an answer to `card` at `now` uses of today's limits, as a reload counts it (`studiedToday`):
 * nothing for a preview, or for a review answered before its study day (only a filtered deck shows
 * one; Anki logs it as filtered, type 3, writeback.ts's `revlogEntry`, and counts it in the
 * filtered deck alone, which has no limits), else `studiedKind`.
 */
export function answerCounts(card: Card, now: Date, dayStartsAtHour: number, preview: boolean, skill = false): 'new' | 'review' | null {
  // A skill card's review uses no room (`isSkillNote`); its first answer uses new room like any new card's.
  if (preview) return null;
  if (skill) return studiedKind(card, dayStartsAtHour) === 'new' ? 'new' : null;
  if (card.sched.state === 2 && studyDayKey(new Date(card.sched.due), dayStartsAtHour) > studyDayKey(now, dayStartsAtHour)) return null;
  return studiedKind(card, dayStartsAtHour);
}

/**
 * The siblings (other cards of the note) to hold back until the next study day once `answered` is
 * answered, by its own deck's preset, as Anki's scheduler buries them (rslib's
 * siblings_for_bury.sql): new siblings with "Bury new siblings", review siblings due today with
 * "Bury review siblings", and learning siblings on a step of a day or more and due today with
 * "Bury interday learning siblings". A learning step within the day is never buried.
 */
export function siblingsToBury(answered: Card, cards: Card[], bury: BurySettings | undefined, now: Date, dayStartsAtHour: number): Card[] {
  if (!bury) return [];
  const end = nextStudyDayStart(now, dayStartsAtHour).getTime();
  const dayOf = (iso: string) => studyDayStart(new Date(iso), dayStartsAtHour).getTime();
  return cards.filter((c) => {
    if (c.noteId !== answered.noteId || c.id === answered.id || c.suspended || c.retired || isBuried(c, now, dayStartsAtHour)) return false;
    if (c.sched.state === 0) return bury.new;
    if (dueMs(c) >= end) return false;
    if (c.sched.state === 2) return bury.reviews;
    const interday = !!c.sched.lastReview && dayOf(c.sched.due) > dayOf(c.sched.lastReview);
    return bury.interdayLearning && interday;
  });
}

/** Cards that can be studied at all: not suspended in Anki, and still generated by their note. */
export function studiable(cards: Card[]): Card[] {
  return cards.filter((c) => !c.suspended && !c.retired);
}

/**
 * Whether Anki has the card buried for today: held back until the next study day. Anki unburies
 * every card when a new day starts, on whichever device opens first, so a card buried before
 * today's study day began is studied as usual here without waiting for that device to sync.
 */
export function isBuried(card: Card, now: Date, dayStartsAtHour: number): boolean {
  return !!card.buriedAt && new Date(card.buriedAt).getTime() >= studyDayStart(now, dayStartsAtHour).getTime();
}

/**
 * When the next learning card comes due, for a session that has run out of cards: the review
 * screen waits for it instead of declaring the deck done. Undefined when none is waiting.
 * Only a step within today counts, or a card being previewed: a day-long step (Anki's queue 3)
 * comes back on its own day, under the review limit, so the session is done rather than waiting
 * for it, as in Anki.
 */
export function nextLearningDue(cards: Card[], opts: QueueOptions): Date | undefined {
  const now = opts.now ?? new Date();
  const dayEnd = nextStudyDayStart(now, opts.dayStartsAtHour).getTime();
  let best: number | undefined;
  for (const c of studiable(cards)) {
    if (isBuried(c, now, opts.dayStartsAtHour)) continue;
    // A card being previewed comes back when its preview time comes, as a learning step does (deckTree.ts).
    const at = c.previewDue ? new Date(c.previewDue).getTime() : dueMs(c);
    if (!c.previewDue && (!isLearning(c) || isInterdayLearning(c, opts.dayStartsAtHour))) continue;
    if (at >= dayEnd) continue;
    if (best === undefined || at < best) best = at;
  }
  return best === undefined ? undefined : new Date(best);
}

export function nextCard(q: Queue): Card | undefined {
  return q.order[0];
}

/** What a deck has already used of today's limits. */
export interface StudiedToday {
  /** New cards answered for the first time. */
  introduced: number;
  /** Answers given to cards in the Review state. */
  reviewed: number;
}

/**
 * What each deck has used of today's limits, by its own cards (a parent deck's entry leaves out
 * its subdecks'; `treeQueue` adds them up), from every answer given today on any device. Answers
 * come as `answersFrom` (stats.ts) reads them: the kept collection's review log for Anki's cards,
 * which holds answers synced from AnkiMobile and Anki and Franki's own (write-back puts them
 * there), and Franki's reviews table for the rest. Counting only Franki's table offered new cards
 * already studied in Anki that day. Pass `reviews` and `revlog` from the start of the study day.
 */
export function studiedToday(input: {
  notes: Note[]; cards: Card[]; reviews: ReviewLogEntry[]; revlog: RevlogRow[]; now: Date; dayStartsAtHour: number;
  /**
   * The kept collection's own counts for each of its decks (`ankiDeckStudied`), or undefined without
   * one. Required, so every caller decides. They're what Anki's limits read, and they know where an
   * answer was given: one given in a filtered deck on another device counts there, not against the
   * card's home deck, which the review log can't tell. Anki's cards are counted from them.
   */
  ankiCounters: AnkiDeckStudied[] | undefined;
}): Map<string, StudiedToday> {
  const start = studyDayStart(input.now, input.dayStartsAtHour).getTime();
  const deckOfNote = new Map(input.notes.map((n) => [n.id, n.deck]));
  // The deck each card is studied in (deckTree.ts's cardDeck): an answer in a filtered deck counts there, as in Anki.
  const deckOf = new Map(input.cards.map((c) => [c.id, c.filteredDeck ?? c.deck ?? deckOfNote.get(c.noteId)]));
  // A skill card's reviews use no limits; its first answer counts as introduced (`isSkillNote`).
  const skillCards = skillCardIds(input.notes, input.cards);
  const out = new Map<string, StudiedToday>();
  // With Anki's counts, an Anki card's answers are counted from them below; a skill card's review is
  // in them too, and comes off its deck's, as it uses no room. Only an answer the collection has
  // (`inCollection`): one Franki couldn't write there (still owed, refused, or a card the collection
  // no longer has) never reached its counts, and is counted from Franki's own row.
  const counted = input.ankiCounters ? new Set(input.cards.filter((c) => c.ankiId).map((c) => c.id)) : new Set<string>();
  const skillReviews = new Map<string, number>();
  for (const a of answersFrom(input)) {
    if (a.at.getTime() < start) continue;
    // A preview uses no limits, as in Anki, and its card is back home by now: counted by where it
    // is, 50 previews took 50 off the home deck's review room.
    if (a.preview) continue;
    // Where it was answered, when that was a filtered deck the card has since left (`Answer.deck`).
    const deck = a.deck ?? deckOf.get(a.cardId);
    if (!deck) continue;
    if (counted.has(a.cardId) && a.inCollection) {
      if (skillCards.has(a.cardId) && !a.wasNew && (a.kind === 'review' || a.interday)) skillReviews.set(deck, (skillReviews.get(deck) ?? 0) + 1);
      continue;
    }
    const s = out.get(deck) ?? { introduced: 0, reviewed: 0 };
    if (skillCards.has(a.cardId) && !a.wasNew) continue; // a skill card's reviews use no room (`isSkillNote`)
    if (a.wasNew) {
      // Each time, as Anki's deck counter goes up: a card reset to new (Forget) and studied again
      // the same day is introduced twice, as the session counted it.
      s.introduced++;
    } else if (a.kind === 'review' || a.interday) {
      // A review, or an answer to a learning card on a day-long step (Anki's queue 3).
      s.reviewed++;
    } else {
      continue;
    }
    out.set(deck, s);
  }
  if (input.ankiCounters) {
    // Anki counts an answer on its deck and every deck above; this map is by each deck's own cards
    // (`treeQueue` adds subdecks up), so a deck's own is its count less its direct subdecks'.
    const counts = new Map(input.ankiCounters.map((d) => [d.deck.toLowerCase(), d]));
    for (const d of input.ankiCounters) {
      const prefix = `${d.deck.toLowerCase()}::`;
      let introduced = d.introduced;
      let reviewed = d.reviewed;
      for (const [name, child] of counts) {
        if (name.startsWith(prefix) && !name.slice(prefix.length).includes('::')) { introduced -= child.introduced; reviewed -= child.reviewed; }
      }
      reviewed -= skillReviews.get(d.deck) ?? 0;
      if (introduced <= 0 && reviewed <= 0) continue;
      const s = out.get(d.deck) ?? { introduced: 0, reviewed: 0 };
      out.set(d.deck, { introduced: s.introduced + Math.max(0, introduced), reviewed: s.reviewed + Math.max(0, reviewed) });
    }
  }
  return out;
}

/**
 * The cards first answered today, on any device: what `studiedToday` counts as introduced, by card.
 * A cram paces its new words by it (`cramNewCards`). Pass `reviews` and `revlog` from the start of the study day.
 */
export function introducedTodayCards(input: { cards: Card[]; reviews: ReviewLogEntry[]; revlog: RevlogRow[]; now: Date; dayStartsAtHour: number }): Set<string> {
  const start = studyDayStart(input.now, input.dayStartsAtHour).getTime();
  const out = new Set<string>();
  for (const a of answersFrom(input)) if (!a.preview && a.wasNew && a.at.getTime() >= start) out.add(a.cardId);
  return out;
}

/** A deck in the kept collection with its "studied today" counts, its subdecks' included, as Anki keeps them. */
export interface AnkiDeckStudied { deck: string; introduced: number; reviewed: number }
