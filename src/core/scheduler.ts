import {
  createEmptyCard,
  default_w,
  fsrs,
  generatorParameters,
  Rating,
  type Card as FsrsCard,
  type Grade,
} from 'ts-fsrs';
import { fsrsGraduatingDays, fsrsReviewDays, fuzzFactor, learningStepWithFuzz, type Balancer } from './ankiFuzz';
import { DAY_STARTS_AT_HOUR } from './config';
import { addCalendarDays, nextStudyDayStart, studyDayStart } from './day';
import type { DeckParams, ReviewLogEntry, SchedState } from './types';

type Engine = ReturnType<typeof fsrs>;

/**
 * The engines are pure FSRS: memory state and review intervals, with no learning steps. Anki's
 * steps are applied on top (`stepOutcome`), since ts-fsrs's differ from Anki's: it graduates a
 * card on any step of a day or more, and its Hard repeats the first step's rule at every step.
 */
const NO_STEPS = { learning_steps: [] as [], relearning_steps: [] as [] };
// No fuzz either: Anki's own fuzz and load balancer are applied on top (ankiFuzz.ts).
const defaultEngine = fsrs(generatorParameters({ enable_fuzz: false, request_retention: 0.9, ...NO_STEPS }));
const engines = new Map<string, Engine>();

/**
 * The FSRS engine for a deck's settings, or the defaults with none. Built once per distinct
 * settings, since the review screen asks for one on every render.
 */
function engineFor(params?: DeckParams): Engine {
  if (!params) return defaultEngine;
  const key = JSON.stringify(params);
  let e = engines.get(key);
  if (!e) {
    e = fsrs(generatorParameters({
      enable_fuzz: false,
      // ts-fsrs migrates FSRS-5 (19) weights to FSRS-6 (21) itself. An empty list means Anki never
      // optimized the preset: leave w out so ts-fsrs uses its defaults rather than warning.
      w: params.weights.length ? params.weights : undefined,
      request_retention: params.desiredRetention,
      maximum_interval: params.maxInterval,
      ...NO_STEPS,
    }));
    engines.set(key, e);
  }
  return e;
}

export type RatingValue = 1 | 2 | 3 | 4;

/**
 * The whole days FSRS counts since a card was last answered, as Anki counts them (rslib
 * scheduler/answering/mod.rs, `next_day_at.elapsed_days_since(last_review_time)`): from the last answer to the end of today's study day, in 24-hour
 * blocks. So two answers in one study day are the same day (FSRS's short-term formula) whatever the
 * clock or the UTC date says, and an answer at 1 AM still belongs to the day before.
 */
export function daysSinceLastReview(lastReview: Date, now: Date, dayStartsAtHour: number): number {
  return Math.max(0, Math.floor((nextStudyDayStart(now, dayStartsAtHour).getTime() - lastReview.getTime()) / DAY_MS));
}

/**
 * The card as ts-fsrs takes it, to be answered at `now`. ts-fsrs counts the days since the last
 * review between UTC dates, which calls a 10-minute step across UTC midnight (7 PM in New York) a
 * day, and a week of evening reviews a day more or less than Anki does. So `last_review` is handed
 * over as the UTC date Anki's count (`daysSinceLastReview`) before `now`'s: ts-fsrs reads nothing
 * else from it, and stamps the answered card with `now`.
 */
function toFsrs(s: SchedState, now: Date, dayStartsAtHour: number, countFrom?: Date): FsrsCard {
  const real = s.lastReview ? new Date(s.lastReview) : undefined;
  const last = countFrom && real && countFrom > real ? countFrom : real;
  const elapsed = last ? daysSinceLastReview(last, now, dayStartsAtHour) : 0;
  return {
    due: new Date(s.due),
    stability: s.stability,
    difficulty: s.difficulty,
    elapsed_days: s.elapsedDays,
    scheduled_days: s.scheduledDays,
    learning_steps: s.learningSteps,
    reps: s.reps,
    lapses: s.lapses,
    state: s.state,
    last_review: last && new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - elapsed)),
  };
}

function fromFsrs(c: FsrsCard): SchedState {
  return {
    due: c.due.toISOString(),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsedDays: c.elapsed_days,
    scheduledDays: c.scheduled_days,
    learningSteps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    lastReview: c.last_review ? c.last_review.toISOString() : null,
  };
}

export function newSchedState(now: Date = new Date()): SchedState {
  return fromFsrs(createEmptyCard(now));
}

export interface ReviewResult {
  sched: SchedState;
  log: Omit<ReviewLogEntry, 'cardId'>;
}

/** Anki's default leech settings, for a deck with no preset: 8 lapses, tag only. */
export const DEFAULT_LEECH = { threshold: 8, suspend: false };

/**
 * Whether an answer made the card a leech, as Anki decides (rslib states/review.rs): a review
 * forgotten, bringing its lapses to the threshold, and again every half-threshold after that
 * (8, 12, 16... by default).
 */
export function becameLeech(before: SchedState, after: SchedState, leech: { threshold: number } = DEFAULT_LEECH): boolean {
  if (before.state !== 2 || after.lapses <= before.lapses) return false;
  const t = leech.threshold;
  const n = after.lapses;
  return t > 0 && n >= t && (n - t) % Math.max(Math.ceil(t / 2), 1) === 0;
}

/** Anki's default steps, when a deck has no preset: learn 1m 10m, relearn 10m. */
export const DEFAULT_LEARN_STEPS = [1, 10];
export const DEFAULT_RELEARN_STEPS = [10];

const DAY_SECS = 86400;
const DAY_MS = DAY_SECS * 1000;
/** A step's length in seconds, as Anki computes it (f32 minutes times 60, truncated). */
const stepSecs = (steps: number[], i: number) => Math.trunc(Math.fround(steps[i]) * 60);
const roundDays = (secs: number) => (secs > DAY_SECS ? Math.round(secs / DAY_SECS) * DAY_SECS : secs);

/**
 * Where an answer on learning or relearning step `index` of `steps` (minutes) sends a card, as
 * Anki's steps do (rslib scheduler/states/steps.rs): Again to the first step; Hard repeats the
 * current step, or on the first step waits between it and the next (half again as long with one
 * step, at most a day more); Good to the next step; Easy, or Good on the last step, graduates.
 */
export function stepOutcome(steps: number[], index: number, rating: RatingValue): { secs: number; index: number } | 'graduate' {
  const len = steps.length;
  if (!len) return 'graduate';
  const i = Math.min(Math.max(index, 0), len - 1);
  if (rating === 1) return { secs: stepSecs(steps, 0), index: 0 };
  if (rating === 2) {
    if (i > 0) return { secs: stepSecs(steps, i), index: i };
    const first = stepSecs(steps, 0);
    const secs = len > 1 ? Math.floor((first + stepSecs(steps, 1)) / 2) : Math.min(Math.floor((first * 3) / 2), first + DAY_SECS);
    return { secs: roundDays(secs), index: 0 };
  }
  if (rating === 3 && i + 1 < len) return { secs: stepSecs(steps, i + 1), index: i + 1 };
  return 'graduate';
}

/**
 * Answers a card. FSRS updates its memory state and gives a graduating or review interval; the
 * deck's own learning and relearning steps (its Anki preset's, else Anki's defaults) decide
 * whether it waits on a step instead. A step of a day or more stays a learning step, as in Anki.
 */
/** What an answer needs to fuzz and place intervals as Anki does. Without it, nothing is fuzzed. */
export interface AnswerContext {
  /** Anki's fuzz seed for the card: its id plus its reps before the answer (`fuzzSeed`). */
  seed?: bigint;
  /** When the study day starts, so a step crossing into a later day becomes a day-long step. */
  dayStartsAtHour?: number;
  /** The load balancer for the card's preset, when the collection has it on. */
  balance?: Balancer;
  /**
   * Schedule the answer as if the card had last been reviewed then, rather than at its real last
   * review. A lookalike seen yesterday reminded you of this card, so remembering it today should
   * count like remembering it a day after a review (a small gain), not after its whole interval.
   * ts-fsrs works out the elapsed time from `last_review`. Ignored unless later than the real one.
   */
  countFrom?: Date;
  /**
   * The most days from today a review may be put off (the day before a cram's day, `capDays` in cram.ts): an
   * interval longer than this is shortened to it, after fuzz and balancing, so the card is due on
   * that day, and so is a day-long learning step that would land after it. Only ever shortens; at
   * least 1.
   */
  capDays?: number;
  /**
   * Good leaves the learning or relearning steps at once, as on the last one: a skill card whose questions for the day
   * have all been had right (`drillCleared`), which would otherwise come back the same day with nothing to ask, and the
   * first answer on a new card of a word already known from its other cards (`goodSkipsSteps`).
   */
  goodGraduates?: boolean;
}

/**
 * The interval FSRS gives a stability, unrounded, as fsrs-rs computes it (in f32): the days until
 * recall falls to the desired retention.
 */
export function rawInterval(stability: number, desiredRetention: number, weights: number[]): number {
  const f = Math.fround;
  // FSRS-4.5 and FSRS-5 weights (17 or 19) carry no decay: theirs is 0.5, never FSRS-6's default.
  const decay = f(-fsrsDecay(weights));
  const factor = f(f(Math.exp(f(f(Math.log(f(0.9))) / decay))) - 1);
  return f(f(stability / factor) * f(f(Math.pow(f(desiredRetention), f(1 / decay))) - 1));
}

/**
 * The decay Anki keeps on a card answered under these weights (rslib's `get_decay_from_params`):
 * the weights' own (FSRS-6's last), FSRS-6's default with none, and 0.5 for FSRS-4.5 or FSRS-5 weights.
 */
export function fsrsDecay(weights: number[]): number {
  return weights.length === 0 ? default_w[20] : weights.length < 21 ? 0.5 : weights[20];
}

/**
 * Answers a card as Anki's v3 scheduler does with FSRS. FSRS updates the memory state; the deck's
 * learning and relearning steps (its Anki preset's, else Anki's defaults) decide whether the card
 * waits on a step (`stepOutcome`), fuzzed by up to 5 minutes, or a day-long step once it crosses
 * into a later day. Otherwise it gets FSRS's interval, fuzzed (or load-balanced) as Anki does:
 * graduating by `fsrsGraduatingDays`, a review by `fsrsReviewDays`, and a forgotten review with
 * no relearning steps by FSRS's own interval, unfuzzed.
 */
export function review(sched: SchedState, rating: RatingValue, now: Date = new Date(), params?: DeckParams, ctx: AnswerContext = {}): ReviewResult {
  const engine = engineFor(params);
  const dayStartsAtHour = ctx.dayStartsAtHour ?? DAY_STARTS_AT_HOUR;
  const outcomes = engine.repeat(toFsrs(sched, now, dayStartsAtHour, ctx.countFrom), now);
  const { card, log } = outcomes[rating as Grade];
  let next = fromFsrs(card);
  const learn = params?.learnSteps ?? DEFAULT_LEARN_STEPS;
  const relearn = params?.relearnSteps ?? DEFAULT_RELEARN_STEPS;
  const retention = params?.desiredRetention ?? 0.9;
  const weights = params?.weights ?? [];
  const maxInterval = params?.maxInterval ?? 36500;
  const factor = ctx.seed !== undefined ? fuzzFactor(ctx.seed) : undefined;
  const raw = (r: RatingValue) => rawInterval(outcomes[r as Grade].card.stability, retention, weights);
  // Calendar days, not 24-hour blocks (addCalendarDays).
  const onDay = (days: number) => addCalendarDays(now, days).toISOString();
  const capped = (days: number) => (ctx.capDays !== undefined && ctx.capDays >= 1 ? Math.min(days, ctx.capDays) : days);
  /** A wait of `secs`: fuzzed within the day, or a day-long step from the start of the day it lands on. */
  const step = (secs: number) => {
    const nextDay = nextStudyDayStart(now, dayStartsAtHour).getTime();
    const untilRollover = Math.floor((nextDay - now.getTime()) / 1000);
    if (secs >= untilRollover) {
      const day = addCalendarDays(new Date(nextDay), Math.floor((secs - untilRollover) / 86400));
      // A day-long step past the cram's cap day lands on that day instead, as a review would.
      const capDay = ctx.capDays !== undefined && ctx.capDays >= 1 ? studyDayStart(addCalendarDays(now, ctx.capDays), dayStartsAtHour) : undefined;
      return (capDay && day > capDay ? capDay : day).toISOString();
    }
    return new Date(now.getTime() + learningStepWithFuzz(ctx.seed, secs) * 1000).toISOString();
  };

  // A new or learning card follows the learning steps; a relearning card, or a review forgotten, the relearning steps.
  const ladder = sched.state === 0 || sched.state === 1 ? { steps: learn, index: sched.state === 0 ? 0 : sched.learningSteps, state: 1 }
    : sched.state === 3 ? { steps: relearn, index: sched.learningSteps, state: 3 }
    : rating === 1 ? { steps: relearn, index: 0, state: 3 }
    : undefined;
  const outcome = ladder && !(rating === 3 && ctx.goodGraduates) ? stepOutcome(ladder.steps, ladder.index, rating) : 'graduate';
  /**
   * The interval a card keeps while it relearns, as Anki keeps one (rslib states/review.rs and
   * relearning.rs, the relearning state's `review.scheduled_days`): FSRS's interval for Again,
   * unfuzzed, set when it's forgotten or missed again, and carried through its other steps. Anki's
   * interval review orders sort by it. A learning card has none.
   */
  const relearnDays = () => (ladder?.state !== 3 ? 0 : sched.state === 2 || rating === 1 ? Math.max(Math.round(raw(1)), 1) : sched.scheduledDays);
  // FSRS-6 (or no weights) may keep a card on a short wait instead of steps, as Anki does when there are none.
  const allowShort = weights.length === 0 || (weights.length >= 19 && weights[17] > 0 && weights[18] > 0);
  if (ladder && outcome !== 'graduate') {
    next = { ...next, state: ladder.state, due: step(outcome.secs), scheduledDays: relearnDays(), learningSteps: outcome.index };
  } else if (ladder && ladder.steps.length === 0 && rating !== 4 && allowShort && raw(rating) < 0.5) {
    next = { ...next, state: ladder.state, due: step(Math.trunc(raw(rating) * 86400)), scheduledDays: ladder.state === 3 ? 1 : 0, learningSteps: 0 };
  } else if (sched.state === 2 && rating === 1) {
    // Forgotten, with no relearning steps: FSRS's interval as it is, as Anki does.
    const days = capped(Math.min(Math.max(Math.round(raw(1)), 1), Math.max(maxInterval, 1)));
    next = { ...next, state: 2, due: onDay(days), scheduledDays: days, learningSteps: 0 };
  } else if (sched.state === 2) {
    const days = capped(fsrsReviewDays([raw(2), raw(3), raw(4)], sched.scheduledDays, maxInterval, factor, ctx.balance)[rating - 2]);
    next = { ...next, state: 2, due: onDay(days), scheduledDays: days, learningSteps: 0 };
  } else {
    const days = capped(fsrsGraduatingDays(rating, { chosen: raw(rating), good: raw(3) }, maxInterval, factor, ctx.balance));
    next = { ...next, state: 2, due: onDay(days), scheduledDays: days, learningSteps: 0 };
  }
  return {
    sched: next,
    log: {
      rating,
      reviewedAt: now.toISOString(),
      state: log.state,
      due: next.due,
      stability: log.stability,
      difficulty: log.difficulty,
    },
  };
}

/** The log entry for an answer in a filtered deck that only previews: the card's schedule as it was. */
export function previewLog(card: { sched: SchedState }, rating: RatingValue, now: Date): ReviewResult['log'] {
  const s = card.sched;
  return { rating, reviewedAt: now.toISOString(), state: s.state, due: s.due, stability: s.stability, difficulty: s.difficulty };
}

/** Human-readable next interval for each rating, e.g. { 1: '1m', 2: '6m', 3: '10m', 4: '4d' }. */
export function previewIntervals(sched: SchedState, now: Date = new Date(), params?: DeckParams, ctx?: AnswerContext): Record<RatingValue, string> {
  const out = {} as Record<RatingValue, string>;
  for (const r of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as const) {
    out[r as RatingValue] = formatInterval(new Date(review(sched, r as RatingValue, now, params, ctx).sched.due).getTime() - now.getTime());
  }
  return out;
}

export function formatInterval(ms: number): string {
  // Each unit is chosen by its rounded value, so 23.7 hours reads "1d" rather than "24h".
  const min = ms / 60000;
  if (min < 1) return '<1m';
  if (Math.round(min) < 60) return `${Math.round(min)}m`;
  const h = min / 60;
  if (Math.round(h) < 24) return `${Math.round(h)}h`;
  const d = h / 24;
  if (Math.round(d) < 30) return `${Math.round(d)}d`;
  const months = Number((d / 30).toFixed(1));
  if (d < 365 && months < 12) return `${String(months)}mo`;
  return `${(d / 365).toFixed(1).replace(/\.0$/, '')}y`;
}

/**
 * A deck's settings: its own, else its nearest ancestor's ("A::B::C" falls back to "A::B", then
 * "A"), else none (the defaults). Anki lists every deck under its preset, so the fallback only
 * matters for a deck that wasn't in the export.
 */
export function paramsForDeck(deck: string, all: Map<string, DeckParams>): DeckParams | undefined {
  const parts = deck.split('::');
  for (let i = parts.length; i > 0; i--) {
    const p = all.get(parts.slice(0, i).join('::'));
    if (p) return p;
  }
  return undefined;
}
