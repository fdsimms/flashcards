import { cardHomeDeck, deckLineage, isInDeck, newLimitOf, reviewLimitOf, type DeckLimits } from './deckTree';
import { compareDeckNames } from './order';
import { forecastSteps, passRate, PASS_RATE_DAYS, type ForecastDay, type ForecastInput } from './forecast';
import { addCalendarDays, studyDayKey, studyDayStart } from './day';
import { studiable } from './queue';
import { skillCardIds } from './skillTag';
import type { Answer } from './stats';
import { paramsForDeck } from './scheduler';
import type { DeckParams, DeckSettings } from './types';
import { vacationPlan } from './vacation';
import { LIMIT_MAX } from './presetOptions';

/**
 * A deck's daily goal (Deck options, "Keep to a daily goal"): how many cards a day, reviews and new
 * cards together, the learner wants to study in it. Each study day Franki works out the new card
 * setting that keeps every one of the next `GOAL_DAYS` days at or under the goal, and sets it.
 *
 * The lever is the deck's own daily new card limit. A goal and a progress gate are never on together
 * (`withoutGateUnderGoal`): the gate's cap is the other way to limit new cards, and Deck options turns
 * each off when the other is turned on. Reviews are never limited to meet a goal: a goal too low for
 * the reviews already scheduled turns new cards off (`over`), and the reviews still come.
 *
 * Nothing here guesses at the learner's history separately: each candidate value is played forward
 * with the Stats forecast (`forecastSteps`: `treeQueue`, the deck's own FSRS settings, Anki's fuzz
 * and load balancer), with the share of reviews passed taken from the deck's own last 30 days
 * (`passRate`). The search tries values from the least upward, doubling, then halves the gap
 * (`tuneSteps`), on the reading that more new cards never mean fewer cards a day.
 *
 * The goal is either cards a day or minutes a day (`GoalUnit`, `DeckSettings.goalUnit`). A minutes goal
 * prices each forecast day by how long this deck's answers take (`goalSeconds`): the new cards started
 * that day at the seconds a new card takes, everything else at the seconds a review takes, both read from
 * the last 30 days of the deck's own review log. A review is timed per card per day, with the repeats after
 * Again, since the forecast counts a card once a day; skill cards are timed apart from words (`deckSeconds`). A deck with too few timed answers borrows the whole
 * collection's average, then a default, and says so (`GoalSeconds.borrowed`), since a guess shown as a
 * measurement is the one answer a setting can't give.
 *
 * A goal holds either every day to it (`GoalFit` `ceiling`, the default) or the average of the days to it
 * (`average`, `DeckSettings.goalFit`). The search is the same; only the figure compared with the goal changes
 * (`goalLoad`: the busiest day, or the mean while new cards are still coming in, `averagedDays`, so the light
 * days after a deck's new cards run out can't make room for heavy ones now). The ceiling is set by the worst day of the month, so one lumpy
 * day can hold a deck to a few new cards while a typical day is far under the goal. The average gives that
 * room back, and some days then run over, since reviews are never held back.
 *
 * New cards count toward the deck's review limit (Anki's default is 200 a day), so a limit lower than the goal has
 * time for leaves new cards out however many the goal sets. The tuning says when that is so (`heldByReviewLimit`,
 * `GoalResult.reviewLimit`), and the screens offer to raise it. Nothing raises it unasked: it is the learner's own
 * setting, and the backlog it holds back comes with the new cards. The new card limits of the decks under it, a language's
 * tiers, can hold it back the same way (`heldBySubdeckLimits`, `GoalResult.subdeckLimits`), and are said and raised the same way.
 *
 * Only the deck's own cards are played forward, for speed: what's left out is other decks' cards on
 * the same preset for the load balancer, and the room other decks use under a parent's limit when
 * the collection applies all parent limits. Neither changes how many cards the deck itself shows
 * unless a parent's limit is what holds it back.
 */

/** How many study days the goal looks ahead, today first: most of a new card's reviews come in its first month. */
export const GOAL_DAYS = 30;
/** The largest goal (Anki's largest daily limit, `LIMIT_MAX`). */
export const MAX_DAILY_GOAL = 9999;
/** What a goal counts: cards a day, or minutes of study a day. */
export type GoalUnit = 'cards' | 'minutes';
/**
 * What a goal holds to: `ceiling`, every one of the next `GOAL_DAYS` at or under it (the default, so no day runs
 * over), or `average`, the average of those days at or under it, which leaves room for more new cards at the price
 * of some days over the goal. Reviews are never held back either way, so an average can't shed a heavy day.
 */
export type GoalFit = 'ceiling' | 'average';
/** The most minutes a day a goal can name: all of it. */
export const MAX_DAILY_MINUTES = 1440;
/** Timed review answers a deck needs in the window before its own average is used; fewer borrow the collection's. */
export const MIN_TIMED_REVIEWS = 50;
/** Timed new cards a deck needs, likewise. */
export const MIN_TIMED_NEW_CARDS = 10;
/** The same for skill cards, which there are far fewer of. */
export const MIN_TIMED_SKILL_REVIEWS = 10;
export const MIN_TIMED_SKILL_NEW_CARDS = 5;
/**
 * Timed cards the other decks need before their average stands in for this deck's. One first drill that took four minutes was
 * otherwise the price of every drill to come, and turned a small goal's new cards off, so no second one ever corrected it.
 */
export const MIN_BORROWED = 5;
/** The fewest days an average is taken over, so one heavy day doesn't decide it. */
export const MIN_AVERAGED_DAYS = 7;
/** Seconds a review and a new card take where too little in the collection has been timed yet. */
export const DEFAULT_REVIEW_SECONDS = 8;
export const DEFAULT_NEW_SECONDS = 25;

/** The unit a deck's goal counts in: cards unless its settings say minutes. */
export const goalUnitOf = (settings: DeckSettings | undefined): GoalUnit => settings?.goalUnit ?? 'cards';
/** What the deck's goal holds to: a ceiling unless its settings say average. */
export const goalFitOf = (settings: DeckSettings | undefined): GoalFit => settings?.goalFit ?? 'ceiling';
/** A search never plays more candidates forward than this, so a deck whose load doesn't settle can't run on. */
const MAX_RUNS = 24;

/** One day's tuning, kept on the phone for Deck options to show (`DeckSettings.goalTuned`). */
export interface GoalResult {
  /** What the goal and the loads count. Absent in a tuning saved before minutes goals: cards. */
  unit?: GoalUnit;
  /** What the goal held to. Absent: a ceiling, which is all there was before the average. */
  fit?: GoalFit;
  /** The seconds a minutes goal priced the days at, and whether they were this deck's own. Only for minutes. */
  seconds?: GoalSeconds;
  /** For a deck in the daily time budget (`src/core/timeBudget.ts`): the key of the whole budget it was worked out for, so a change to the total or any weight tunes again. */
  budget?: string;
  /** The study day it was worked out on (`studyDayKey`); a new day tunes again. */
  day: string;
  /** The goal it was worked out for, so a changed goal tunes again at once. */
  goal: number;
  /** The value set: new cards a day. */
  value: number;
  /** New cards today at that value, as the forecast plays today. */
  newToday: number;
  /** Cards (or, for a minutes goal, minutes) expected each day, reviews and new together, today first. */
  loads: number[];
  /** For an average: how many of `loads`, today first, it was taken over (`averagedDays`). Absent: all of them. */
  averagedDays?: number;
  /** For a minutes goal: the cards (reviews and new together) behind each day of `loads`, so the screen can say both. Absent for a cards goal, whose `loads` already are cards, and in a tuning saved before this. */
  cardLoads?: number[];
  /** Even with no new cards, some day goes over the goal: new cards are off. */
  over: boolean;
  /** The deck's review limit is what keeps new cards out, not the goal (`heldByReviewLimit`): the limit, and the one the goal has time for. */
  reviewLimit?: ReviewLimitHold;
  /** The new card limits of decks under it (its tiers) are what keeps new cards out, not the goal (`heldBySubdeckLimits`). */
  subdeckLimits?: SubdeckLimitHold;
  /** The deck is in the time budget and its language is being maintained, so nothing was set (`keptMaintaining`). */
  maintained?: true;
}

/** A review limit too low for a goal: what it is, and what to raise it to. */
export interface ReviewLimitHold { limit: number; raiseTo: number }

/** New card limits of decks under a goal's deck that are too low for it: each deck with its limit, and what to raise them to. */
export interface SubdeckLimitHold { decks: { deck: string; limit: number }[]; raiseTo: number }

/** The most a goal can name in a unit. */
export const maxGoal = (unit: GoalUnit): number => (unit === 'minutes' ? MAX_DAILY_MINUTES : MAX_DAILY_GOAL);

/** The goal typed on Deck options, or why it can't be used. Refused inline, never quietly changed into another number. */
export function parseDailyGoal(text: string, unit: GoalUnit): { goal: number } | { error: string } {
  const t = text.trim();
  const goal = Number(t);
  if (!/^\d+$/.test(t) || goal < 1 || goal > maxGoal(unit)) {
    return { error: unit === 'minutes' ? `Enter a whole number of minutes from 1 to ${MAX_DAILY_MINUTES}.` : `Enter a whole number from 1 to ${MAX_DAILY_GOAL}.` };
  }
  return { goal };
}

/** Whether a deck's tuning is still current: worked out today, for the goal and the unit it has now. */
export function tunedToday(settings: DeckSettings | undefined, now: Date, dayStartsAtHour: number): boolean {
  const t = settings?.goalTuned;
  return !!t && settings?.dailyGoal === t.goal && (t.unit ?? 'cards') === goalUnitOf(settings) && (t.fit ?? 'ceiling') === goalFitOf(settings) && t.day === studyDayKey(now, dayStartsAtHour);
}

/** What the last `PASS_RATE_DAYS` days of answers say about how long studying takes. */
export interface AnswerTimes {
  /** Mean seconds a card's review took in a day, its repeats after Again added in; undefined with none. */
  reviewSecs?: number;
  /** How many timed reviews that is: cards per study day, not taps. */
  reviews: number;
  /** Mean seconds a new card took in all (its learning answers added up); undefined with none. */
  newSecs?: number;
  /** How many new cards that is. */
  newCards: number;
}

/**
 * How long answers took: the mean seconds of a review, and of a new card across all its learning answers
 * (the cost of starting it, not of one tap). A review is one card on one study day, the relearning answers
 * after Again included, which is what one card of a forecast day stands for. An answer with no time (Franki's own row for a card Anki's log
 * lacks, `takenMs` 0) is left out, since counting it would pull the mean toward zero. Each time is already
 * capped at the preset's "Maximum answer seconds" (`answerTimeMs`), so a phone put down mid-card isn't in it.
 */
export function answerTimes(answers: Answer[], now: Date, dayStartsAtHour: number): AnswerTimes {
  const since = addCalendarDays(studyDayStart(now, dayStartsAtHour), -(PASS_RATE_DAYS - 1)).getTime();
  let reviewMs = 0;
  const reviewed = new Set<string>();
  const newMs = new Map<string, number>();
  for (const a of answers) {
    if (a.at.getTime() < since || a.takenMs <= 0) continue;
    if (a.kind === 'learn') newMs.set(a.cardId, (newMs.get(a.cardId) ?? 0) + a.takenMs);
    else { reviewMs += a.takenMs; reviewed.add(`${a.cardId}\u0000${studyDayKey(a.at, dayStartsAtHour)}`); }
  }
  const reviews = reviewed.size;
  const newTotal = [...newMs.values()].reduce((n, v) => n + v, 0);
  return {
    reviews, newCards: newMs.size,
    ...(reviews ? { reviewSecs: reviewMs / reviews / 1000 } : {}),
    ...(newMs.size ? { newSecs: newTotal / newMs.size / 1000 } : {}),
  };
}

/** The seconds a minutes goal prices a day at, and where they came from. */
export interface GoalSeconds {
  /** Seconds a review takes. */
  review: number;
  /** Seconds a new card takes in all. */
  new: number;
  /** Either one is not this deck's own average: borrowed from the whole collection, or the default. */
  borrowed: boolean;
  /** Either one is the default, because too little in the collection has been timed (`MIN_BORROWED`): a guess, not an average. */
  guessed: boolean;
  /** Timed reviews the deck has in the window, for saying how little it is when borrowed. */
  answers: number;
  /** The seconds its skill cards are priced at, where it has any. */
  skill?: { review: number; new: number };
}

/** The averages other decks can lend, each only once `MIN_BORROWED` cards were timed for it. */
const lendable = (all: AnswerTimes): { review?: number; new?: number } => ({
  review: all.reviews >= MIN_BORROWED ? all.reviewSecs : undefined,
  new: all.newCards >= MIN_BORROWED ? all.newSecs : undefined,
});

/**
 * The seconds for a deck: its own average where it has enough timed answers (`MIN_TIMED_REVIEWS`,
 * `MIN_TIMED_NEW_CARDS`), else the whole collection's (from `MIN_BORROWED`), else the default. Each of the two is chosen on its
 * own, since a deck can have plenty of reviews and no new cards yet.
 */
export function goalSeconds(own: AnswerTimes, all: AnswerTimes): GoalSeconds {
  const pick = (mine: number | undefined, enough: boolean, others: number | undefined, fallback: number) =>
    mine !== undefined && enough ? { secs: mine, own: true, guess: false } : { secs: others ?? fallback, own: false, guess: others === undefined };
  const others = lendable(all);
  const review = pick(own.reviewSecs, own.reviews >= MIN_TIMED_REVIEWS, others.review, DEFAULT_REVIEW_SECONDS);
  const fresh = pick(own.newSecs, own.newCards >= MIN_TIMED_NEW_CARDS, others.new, DEFAULT_NEW_SECONDS);
  return { review: review.secs, new: fresh.secs, borrowed: !review.own || !fresh.own, guessed: review.guess || fresh.guess, answers: own.reviews };
}

/**
 * A deck's seconds from the answers on record: words by `goalSeconds`, and, where the deck has skill cards,
 * those apart, since a drill takes several times as long as a word and there are too few of them to move a
 * shared average. Skill cards take the deck's own skill times, else every deck's, else the words' times.
 */
export function deckSeconds(answers: Answer[], own: Set<string>, skill: Set<string>, now: Date, dayStartsAtHour: number): GoalSeconds {
  const times = (keep: (a: Answer) => boolean) => answerTimes(answers.filter(keep), now, dayStartsAtHour);
  const words = goalSeconds(times((a) => own.has(a.cardId) && !skill.has(a.cardId)), times((a) => !skill.has(a.cardId)));
  if (![...own].some((id) => skill.has(id))) return words;
  const mine = times((a) => own.has(a.cardId) && skill.has(a.cardId));
  const every = lendable(times((a) => skill.has(a.cardId)));
  return {
    ...words,
    skill: {
      review: (mine.reviews >= MIN_TIMED_SKILL_REVIEWS ? mine.reviewSecs : undefined) ?? every.review ?? words.review,
      new: (mine.newCards >= MIN_TIMED_SKILL_NEW_CARDS ? mine.newSecs : undefined) ?? every.new ?? words.new,
    },
  };
}

/** How long studying takes the learner in a deck, for sizing Today's plan. */
export interface StudyPace {
  /** Seconds a review takes. */
  review: number;
  /** Seconds a new word takes in all, its learning answers added up. */
  new: number;
}

/**
 * How long a deck's cards take the learner, for sizing Today's plan (src/tools/plan.ts). A review is `goalSeconds`
 * over all the deck's answers, skill cards included, since the plan's count of due cards has them in too and each
 * weighs as much here as it comes up. A new word is what a minutes goal prices one at (`deckSeconds`), skill cards
 * left out: a drill takes several times as long, and the plan prices a grammar point's card on its own.
 */
export function studyPace(input: Pick<GoalBase, 'notes' | 'cards'>, deck: string, answers: Answer[], now: Date, dayStartsAtHour: number): StudyPace {
  const { own } = deckSlice(input, deck);
  return {
    review: goalSeconds(answerTimes(answers.filter((a) => own.has(a.cardId)), now, dayStartsAtHour), answerTimes(answers, now, dayStartsAtHour)).review,
    new: deckSeconds(answers, own, skillCardIds(input.notes, input.cards), now, dayStartsAtHour).new,
  };
}

/** What the forecast needs about the whole collection; the deck's own share is cut from it here. */
export type GoalBase = Pick<ForecastInput, 'notes' | 'cards' | 'params' | 'collection' | 'studied' | 'startedToday' | 'settings' | 'vacation' | 'maintained' | 'held' | 'now'>;

export interface GoalInput extends GoalBase {
  deck: string;
  goal: number;
  /** What `goal` counts. Required, so a caller has to say whether it is playing cards or minutes. */
  unit: GoalUnit;
  /** What `goal` holds to. Required, so a caller has to say whether a day over the goal is allowed. */
  fit: GoalFit;
  /** Every answer on record from at least `PASS_RATE_DAYS` back; only the deck's own set its pass rate. */
  answers: Answer[];
}

/** The most cards a day on any of the days played. */
const peak = (loads: number[]) => loads.reduce((m, v) => Math.max(m, v), 0);
/** The mean of the first `days` of them, all by default. */
export function meanLoad(loads: number[], days = loads.length): number {
  const kept = loads.slice(0, days);
  return kept.length ? kept.reduce((n, v) => n + v, 0) / kept.length : 0;
}
/**
 * How many days, today first, an average is taken over: up to the last one that starts at least half as many
 * new cards as the busiest does, and never under `MIN_AVERAGED_DAYS`. After that the new cards are running out
 * (a subdeck or two may trickle on), and averaging those light days in let a deck run far over its goal until
 * then. All of them where no new cards come in at all.
 */
export function averagedDays(introduced: number[]): number {
  const most = peak(introduced);
  if (most <= 0) return introduced.length;
  let last = 0;
  introduced.forEach((n, i) => { if (n * 2 >= most) last = i; });
  return Math.min(introduced.length, Math.max(MIN_AVERAGED_DAYS, last + 1));
}
/** The figure a goal is held to: its busiest day, or its average while new cards are coming in. `introduced` is each day's new cards. */
export const goalLoad = (loads: number[], fit: GoalFit, introduced: number[]): number =>
  (fit === 'average' ? meanLoad(loads, averagedDays(introduced)) : peak(loads));

/** A deck's own notes and cards (home deck, subdecks included) out of the collection's, for playing it forward alone. */
export function deckSlice(input: Pick<GoalBase, 'notes' | 'cards'>, deck: string): { notes: GoalBase['notes']; cards: GoalBase['cards']; own: Set<string> } {
  const notes = input.notes.filter((n) => isInDeck(n.deck, deck));
  const deckOfNote = new Map(notes.map((n) => [n.id, n.deck]));
  const cards = input.cards.filter((c) => {
    const noteDeck = deckOfNote.get(c.noteId);
    return noteDeck !== undefined && isInDeck(cardHomeDeck(c, noteDeck), deck);
  });
  return { notes, cards, own: new Set(cards.map((c) => c.id)) };
}

/** One forecast of a deck at a daily new card limit: each day priced in the goal's unit, and for minutes also counted in cards. */
export interface GoalRun { loads: number[]; cardLoads?: number[]; introduced: number[]; newToday: number }

/**
 * Plays a deck forward `GOAL_DAYS` at a daily new card limit and prices each day: in cards, or in minutes
 * where `seconds` is given. A forecast day a time, so a screen can hand the thread back between days.
 * `base` is the deck's own slice (`deckSlice`), `rate` its pass rate. `tried` tries another review limit too, or other limits
 * for the decks under it.
 */
export function* playDeck(base: GoalBase, deck: string, rate: number, seconds: GoalSeconds | undefined, newPerDay: number, tried: { reviewsPerDay?: number; subdecks?: ReadonlyMap<string, number> } = {}): Generator<void, GoalRun> {
  const trial: ForecastInput = { ...base, roots: [deck], passRate: rate, days: GOAL_DAYS, limits: new Map<string, Partial<DeckLimits>>([[deck, { newPerDay, reviewsPerDay: tried.reviewsPerDay }], ...[...(tried.subdecks ?? [])].map(([d, n]) => [d, { newPerDay: n }] as const)]) };
  const steps = forecastSteps(trial);
  let step = steps.next();
  while (!step.done) { yield; step = steps.next(); }
  // `introduced` is part of `expected`, so the reviews of a day are the rest of it.
  const cards = (d: ForecastDay) => d.scheduled + d.expected;
  const load = (d: ForecastDay) => {
    if (!seconds) return cards(d);
    // Skill cards are part of both counts; without times of their own they cost what words do.
    const skill = seconds.skill ?? seconds;
    const skillReviews = d.skill - d.skillIntroduced;
    return ((d.introduced - d.skillIntroduced) * seconds.new + d.skillIntroduced * skill.new
      + (cards(d) - d.introduced - skillReviews) * seconds.review + skillReviews * skill.review) / 60;
  };
  const days = step.value.days;
  return { loads: days.map(load), ...(seconds ? { cardLoads: days.map(cards) } : {}), introduced: days.map((d) => d.introduced), newToday: days[0]?.introduced ?? 0 };
}

/** The limit offered is a round number, as a person would type one, and never more than the goal has time for. */
const LIMIT_STEP = 10;
/** How much further ahead, as a share, the month's new cards have to be for the limit to be worth raising: a card or two isn't. */
const WORTH_RAISING = 0.1;

/**
 * What a deck's kept tuning said of its review limit (`GoalResult.reviewLimit`), for the screens: only while the limit is
 * still the one it was worked out at, since one changed since (in Anki options, or by a sync) isn't what it describes.
 */
function reviewLimitHold(deck: string, settings: DeckSettings | undefined, params: Map<string, DeckParams>): ReviewLimitHold | undefined {
  const hold = settings?.goalTuned?.reviewLimit;
  return hold && reviewLimitOf(deck, params, settings) === hold.limit ? hold : undefined;
}

/** The same for the limits of the decks under it (`GoalResult.subdeckLimits`): only while each is still what it was. */
function subdeckLimitHold(deck: string, all: Map<string, DeckSettings>, params: Map<string, DeckParams>): SubdeckLimitHold | undefined {
  const hold = all.get(deck)?.goalTuned?.subdeckLimits;
  return hold?.decks.every((d) => newLimitOf(d.deck, params, all.get(d.deck)) === d.limit) ? hold : undefined;
}

/** The limit a deck's kept tuning found holding new cards back, for the screens to say and offer to raise. */
export type LimitHold = { review: ReviewLimitHold } | { subdecks: SubdeckLimitHold };

export function limitHold(deck: string, all: Map<string, DeckSettings>, params: Map<string, DeckParams>): LimitHold | undefined {
  const review = reviewLimitHold(deck, all.get(deck), params);
  if (review) return { review };
  const subdecks = subdeckLimitHold(deck, all, params);
  return subdecks && { subdecks };
}

/** What `heldByLimits` needs: the deck's own slice, what the goal is, and `run`, the month as tuned at `newPerDay`. */
interface HeldInput { base: GoalBase; deck: string; rate: number; seconds: GoalSeconds | undefined; goal: number; newPerDay: number; run: GoalRun }

/** The new cards started by the end of each day. */
const startedByDay = (r: GoalRun): number[] => { let n = 0; return r.introduced.map((v) => (n += v)); };
/** Whether a month starts its new cards enough sooner than another for the limit between them to be worth raising. Sooner, not more: a deck that runs out within the month starts them all either way. */
function startsSooner(lifted: GoalRun, run: GoalRun): boolean {
  const ahead = (r: GoalRun) => startedByDay(r).reduce((n, v) => n + v, 0);
  return ahead(lifted) > ahead(run) * (1 + WORTH_RAISING);
}
/** Whether a limit could be holding the deck back at all: the month as tuned came up short of the new cards set. Not during a vacation, whose limits are lowered on purpose. */
function cameUpShort({ base, newPerDay, run }: HeldInput): boolean {
  if (newPerDay <= 0 || vacationPlan(base.vacation, base.now, base.collection.dayStartsAtHour)) return false;
  const unstarted = newCardCeiling(base.cards, undefined, undefined, Infinity);
  return startedByDay(run).some((n, d) => n < Math.min(newPerDay * (d + 1), unstarted));
}

/**
 * What keeps new cards out besides the goal, for its result: the deck's review limit, or else the new card limits of the
 * decks under it. One at a time, since raising the first tunes the goal again, which then says the second if it holds too.
 */
export function* heldByLimits(a: HeldInput): Generator<void, Pick<GoalResult, 'reviewLimit' | 'subdeckLimits'>> {
  if (!cameUpShort(a)) return {};
  const reviewLimit = yield* heldByReviewLimit(a);
  if (reviewLimit) return { reviewLimit };
  const subdeckLimits = yield* heldBySubdeckLimits(a);
  return subdeckLimits ? { subdeckLimits } : {};
}

/**
 * Whether the deck's review limit, and not its goal, is what keeps new cards out at the limit the tuning chose, and what
 * to raise it to: as many cards as the goal itself has time for, so a backlog let through is still no more than a
 * goal's worth a day. Found by playing the month once more with the higher limit and seeing new cards start sooner
 * (`startsSooner`), so "New cards ignore review limit" and a deck with nothing left to start need no rule of their own.
 */
function* heldByReviewLimit(a: HeldInput): Generator<void, ReviewLimitHold | undefined> {
  const { base, deck, seconds } = a;
  const limit = reviewLimitOf(deck, base.params, base.settings.get(deck));
  const room = seconds ? (a.goal * 60) / seconds.review : a.goal;
  const raiseTo = Math.min(LIMIT_MAX, seconds ? Math.floor(room / LIMIT_STEP) * LIMIT_STEP : room);
  if (raiseTo <= limit) return undefined;
  const lifted = yield* playDeck(base, deck, a.rate, seconds, a.newPerDay, { reviewsPerDay: raiseTo });
  return startsSooner(lifted, a.run) ? { limit, raiseTo } : undefined;
}

/**
 * Whether the new card limits of the decks under it hold the goal back: tiers at 1 new card a day each start three a day
 * however many the goal sets. A deck counts when its limit is under what the goal set and more is waiting in it than a day
 * of that limit. One with no new cards at all (0), a goal of its own or a share of the time budget is left out, being set
 * that way on purpose, and so is one with no limit of its own to raise (`goalTarget`). Raised to the most new cards a day the
 * goal could pay for, since the goal still decides how many of them come.
 */
function* heldBySubdeckLimits(a: HeldInput): Generator<void, SubdeckLimitHold | undefined> {
  const { base, deck, seconds } = a;
  const deckOfNote = new Map(base.notes.map((n) => [n.id, n.deck]));
  const waiting = new Map<string, number>();
  for (const c of studiable(base.cards)) {
    if (c.sched.state !== 0) continue;
    for (const d of deckLineage(cardHomeDeck(c, deckOfNote.get(c.noteId) ?? deck))) if (d !== deck && isInDeck(d, deck)) waiting.set(d, (waiting.get(d) ?? 0) + 1);
  }
  const decks = [...waiting].flatMap(([d, n]) => {
    const own = base.settings.get(d);
    const limit = newLimitOf(d, base.params, own);
    const low = limit > 0 && limit < a.newPerDay && n > limit;
    return low && own?.dailyGoal === undefined && own?.budgetWeight === undefined && goalTarget(d, own, base.params) ? [{ deck: d, limit }] : [];
  }).sort((x, y) => compareDeckNames(x.deck, y.deck));
  if (!decks.length) return undefined;
  const most = seconds ? Math.floor((a.goal * 60) / seconds.new) + 1 : a.goal;
  const raiseTo = Math.min(LIMIT_MAX, Math.ceil(most / LIMIT_STEP) * LIMIT_STEP);
  const lifted = yield* playDeck(base, deck, a.rate, seconds, a.newPerDay, { subdecks: new Map(decks.map((d) => [d.deck, raiseTo])) });
  return startsSooner(lifted, a.run) ? { decks, raiseTo } : undefined;
}

/** The most new cards a day a deck can use in the window: what it has left to start, and no more than its minutes could pay for. */
export function newCardCeiling(cards: GoalBase['cards'], minutes: number | undefined, seconds: GoalSeconds | undefined, cardGoal: number): number {
  const unstarted = studiable(cards).filter((c) => c.sched.state === 0).length;
  // For minutes, a day that starts more new cards than the goal has minutes for can't fit, whatever the reviews.
  return Math.min(seconds && minutes !== undefined ? Math.floor((minutes * 60) / seconds.new) + 1 : cardGoal, unstarted);
}

/**
 * The search, a forecast day at a time so a screen can hand the thread back between days (as
 * `forecastSteps` does). The return value is the day's tuning.
 */
export function* tuneSteps(input: GoalInput): Generator<void, GoalResult> {
  const { deck, goal, now } = input;
  const h = input.collection.dayStartsAtHour;
  const { notes, cards, own } = deckSlice(input, deck);
  const deckAnswers = input.answers.filter((a) => own.has(a.cardId));
  const rate = passRate(deckAnswers, now, h);
  const seconds = input.unit === 'minutes' ? deckSeconds(input.answers, own, skillCardIds(input.notes, input.cards), now, h) : undefined;
  const base: GoalBase = { ...input, notes, cards };

  // No new cards is the least the limit allows, and past what the deck has left to start or the goal
  // itself a larger value can change nothing in the window.
  const lo = 0;
  const hi = newCardCeiling(cards, goal, seconds, goal);

  const runs = new Map<number, GoalRun>();
  function* run(value: number): Generator<void, GoalRun> {
    const done = runs.get(value);
    if (done) return done;
    const r = yield* playDeck(base, deck, rate, seconds, value);
    runs.set(value, r);
    return r;
  }
  const fits = function* (value: number): Generator<void, boolean> {
    const r = yield* run(value);
    return goalLoad(r.loads, input.fit, r.introduced) <= goal;
  };
  // Minutes are shown to a tenth, which is as fine as the seconds they come from.
  const shown = (loads: number[]) => (seconds ? loads.map((v) => Math.round(v * 10) / 10) : loads);
  const result = (value: number, r: GoalRun, over: boolean): GoalResult =>
    ({ unit: input.unit, ...(input.fit === 'average' ? { fit: input.fit, averagedDays: averagedDays(r.introduced) } : {}), ...(seconds ? { seconds } : {}), day: studyDayKey(now, h), goal, value, newToday: r.newToday, loads: shown(r.loads), ...(r.cardLoads ? { cardLoads: r.cardLoads } : {}), over });

  if (!(yield* fits(lo))) {
    // Nothing fits, so no new cards.
    return result(0, yield* run(lo), true);
  }
  let good = lo;
  let bad: number | undefined;
  for (let stride = 1; good < hi && runs.size < MAX_RUNS; stride *= 2) {
    const x = Math.min(hi, good + stride);
    if (yield* fits(x)) good = x;
    else { bad = x; break; }
  }
  while (bad !== undefined && bad - good > 1 && runs.size < MAX_RUNS) {
    const mid = Math.floor((good + bad) / 2);
    if (yield* fits(mid)) good = mid;
    else bad = mid;
  }
  const chosen = yield* run(good);
  return { ...result(good, chosen, false), ...(yield* heldByLimits({ base, deck, rate, seconds, goal, newPerDay: good, run: chosen })) };
}

/** The whole search at once (tests; a screen runs `tuneSteps` a day at a time). */
export function tune(input: GoalInput): GoalResult {
  const steps = tuneSteps(input);
  for (let step = steps.next(); ; step = steps.next()) if (step.done) return step.value;
}

/**
 * Where a deck's goal sets its new card limit: `anki`, the deck's own daily new limit in the
 * collection (Anki's "This deck"), so the other decks on its preset keep theirs; `own`, Deck options'
 * own limit for a deck with no Anki preset. Undefined when there's nothing a goal can set: a filtered
 * deck, or a deck made in Franki under an Anki deck, which studies with that deck's limits.
 */
export type GoalTarget = 'anki' | 'own';

export function goalTarget(deck: string, settings: DeckSettings | undefined, params: Map<string, DeckParams>): GoalTarget | undefined {
  const own = params.get(deck);
  if (paramsForDeck(deck, params)?.filtered) return undefined;
  if (own) return 'anki';
  return paramsForDeck(deck, params) ? undefined : 'own';
}

/**
 * The deck's settings with a goal and a gate never both on: the gate's cap dropped where a goal is
 * set. A goal turned on over a gate does this, and so does a deck that had both before they excluded
 * each other, whose `goalTuned` and `goalReplaced` were worked out for the gate's cap and are dropped
 * with it (the first tuning after reads the new limit's own). The same object back when there's nothing to drop.
 */
export function withoutGateUnderGoal(settings: DeckSettings): DeckSettings {
  if ((settings.dailyGoal === undefined && settings.budgetWeight === undefined) || settings.gateCap === undefined) return settings;
  const { goalReplaced: _replaced, ...rest } = settings;
  return { ...rest, gateCap: undefined, goalTuned: undefined };
}

/**
 * What a deck's answers today say: whether any were given, and how many new cards were started.
 * Answers already given are not in the forecast's load, which is why a tuning that runs after them
 * reads a lighter day than the morning's did.
 */
export function answeredToday(answers: Answer[], own: Set<string>, now: Date, dayStartsAtHour: number): { any: boolean; introduced: number } {
  const start = studyDayStart(now, dayStartsAtHour).getTime();
  let any = false;
  let introduced = 0;
  for (const a of answers) {
    if (a.preview || a.at.getTime() < start || !own.has(a.cardId)) continue;
    any = true;
    if (a.wasNew) introduced++;
  }
  return { any, introduced };
}

/**
 * A tuning that never raises the day's new cards above what was set the same study day.
 * Answers already given are not counted in the load, so a retune after finishing the reviews would
 * read a lighter day and offer another new card. A lower value (a smaller goal) applies at once; a
 * higher one waits for the next study day. With no earlier tuning today to compare with (the day's
 * first one ran after the answers, or its result was lost), answers given today hold the value to the
 * new cards already started, so none more are offered.
 */
export function neverRaisedToday(prior: GoalResult | undefined, r: GoalResult, today?: { any: boolean; introduced: number }): GoalResult {
  // Maintained since the day began: nothing was set today to compare with.
  const set = prior?.day === r.day && !(prior.maintained && !prior.value) ? prior : undefined;
  if (set) return r.value > set.value ? { ...r, value: set.value } : r;
  return today?.any && r.value > today.introduced ? { ...r, value: today.introduced } : r;
}

/**
 * A maintained deck's settings with the budget's tuning kept for the screens and nothing set, so its limit is what it
 * was when it's learned again. A value set earlier the same day stays in it, so switching to Maintaining and back
 * doesn't lose the day's new cards (`neverRaisedToday`).
 */
export function keptMaintaining(settings: DeckSettings, r: GoalResult): DeckSettings {
  const prior = settings.goalTuned;
  return { ...settings, goalTuned: { ...r, value: prior?.day === r.day ? prior.value : 0 } };
}

/**
 * The deck's own settings with a day's tuning applied: a preset-less deck's own daily new limit set,
 * and the result kept for Deck options. An `anki` target takes its limit in the collection instead
 * (`saveDeckNewLimit`, src/anki/presetService.ts). `replaced` is the value there before this write
 * (null for none of the deck's own); the first one the goal replaced is kept, to put back when the
 * goal is turned off.
 */
export function withTuning(settings: DeckSettings, r: GoalResult, target: GoalTarget, replaced: number | null): DeckSettings {
  const goalReplaced = settings.goalReplaced !== undefined ? settings.goalReplaced : replaced;
  return target === 'own' ? { ...settings, newPerDay: r.value, goalTuned: r, goalReplaced } : { ...settings, goalTuned: r, goalReplaced };
}

/**
 * The deck's settings with its goal turned off, and what the goal replaced put back: Deck options' own
 * limit. For an `anki` target, `ankiLimit` is the deck's own limit to put back in the collection
 * (null: take it off, so the deck follows its preset again); undefined when there's nothing to put
 * back (never tuned).
 */
export function goalTurnedOff(settings: DeckSettings, target: GoalTarget | undefined): { settings: DeckSettings; ankiLimit?: number | null } {
  const { goalReplaced, ...rest } = settings;
  const off: DeckSettings = { ...rest, dailyGoal: undefined, goalUnit: undefined, goalFit: undefined, budgetWeight: undefined, goalTuned: undefined };
  if (goalReplaced === undefined || !target) return { settings: off };
  if (target === 'own') return { settings: { ...off, newPerDay: goalReplaced ?? undefined } };
  return { settings: off, ankiLimit: goalReplaced };
}
