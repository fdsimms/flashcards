/**
 * A card's FSRS memory state worked out from its review log, as Anki works it out when a deck's
 * cards move to a preset with other weights, the weights or a retention change, or a preset is
 * removed (rslib's scheduler/fsrs/memory_state.rs and params.rs `reviews_for_fsrs`, then fsrs-rs
 * 6.6.2's `memory_state`). fsrs-rs computes in 32-bit floats, so every step here is rounded to f32
 * (`Math.fround`), as src/core/ankiFuzz.ts does for Anki's fuzz; tests/fixtures/anki/
 * make-memory-vectors.py records what Anki makes of the same histories.
 */

const f = Math.fround;

/** One review log row, as the collection keeps it. */
export interface ReplayRevlog {
  /** Milliseconds since the epoch: when the answer was given. */
  id: number;
  /** The button (1 to 4), or 0 for a row no button made (a reset, a set due date, a reschedule). */
  ease: number;
  /** Days, or a negative number of seconds for a step within the day. */
  ivl: number;
  /** Ease in thousandths (2500), 0 for a reset or a cram. */
  factor: number;
  /** RevlogReviewKind: 0 learning, 1 review, 2 relearning, 3 filtered, 4 manual, 5 rescheduled. */
  type: number;
}

export interface MemoryState { stability: number; difficulty: number }

const S_MIN = 0.001;
const S_MAX = 36500;
const D_MIN = 1;
const D_MAX = 10;
const FSRS5_DEFAULT_DECAY = 0.5;
/** fsrs-rs's DEFAULT_PARAMETERS (FSRS-6), used for a preset with no weights of its own. */
export const FSRS_DEFAULT_PARAMETERS = [
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835,
  0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
];

/** The 21 parameters fsrs-rs runs with for a preset's weights (`check_and_fill_parameters`): none, FSRS-4.5's 17 or FSRS-5's 19 filled out as it does. */
export function fsrsParameters(weights: number[]): number[] {
  const w = weights.map(f);
  if (w.length === 0) return FSRS_DEFAULT_PARAMETERS.map(f);
  if (w.length === 17) {
    const p = [...w];
    p[4] = f(f(p[5] * 2) + p[4]);
    p[5] = f(f(Math.log(f(f(p[5] * 3) + 1))) / 3);
    p[6] = f(p[6] + 0.5);
    return [...p, 0, 0, 0, f(FSRS5_DEFAULT_DECAY)];
  }
  if (w.length === 19) return [...w, 0, f(FSRS5_DEFAULT_DECAY)];
  if (w.length === 21) return w;
  throw new Error(`FSRS weights have to number 0, 17, 19 or 21, not ${w.length}.`);
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const exp = (x: number) => f(Math.exp(x));
const pow = (a: number, b: number) => f(Math.pow(a, b));

function forgettingCurve(w: number[], t: number, s: number): number {
  const decay = f(-w[20]);
  const factor = f(exp(f(f(Math.log(f(0.9))) / decay)) - 1);
  return pow(f(f(f(t / s) * factor) + 1), decay);
}
const initStability = (w: number[], rating: number) => w[Math.min(Math.max(rating - 1, 0), 3)];
const initDifficulty = (w: number[], rating: number) => f(f(w[4] - exp(f(w[5] * Math.max(rating - 1, 0)))) + 1);

/** fsrs-rs's `step`: the state after one review `deltaT` days after the last. */
function step(w: number[], deltaT: number, rating: number, state: MemoryState, nth: number): MemoryState {
  const lastS = clamp(state.stability, S_MIN, S_MAX);
  const lastD = clamp(state.difficulty, D_MIN, D_MAX);
  const r = forgettingCurve(w, deltaT, lastS);
  const hard = rating === 2 ? w[15] : 1;
  const easy = rating === 4 ? w[16] : 1;
  const success = f(lastS * f(f(f(f(f(f(exp(w[8]) * f(11 - lastD)) * pow(lastS, f(-w[9]))) * f(exp(f(f(1 - r) * w[10])) - 1)) * hard) * easy) + 1));
  const failure = Math.min(
    f(f(f(w[11] * pow(lastD, f(-w[12]))) * f(pow(f(lastS + 1), w[13]) - 1)) * exp(f(f(1 - r) * w[14]))),
    f(lastS / exp(f(w[17] * w[18]))),
  );
  const sinc = f(exp(f(w[17] * f(f(rating - 3) + w[18]))) * pow(lastS, f(-w[19])));
  const shortTerm = f(lastS * (rating >= 2 ? Math.max(sinc, 1) : sinc));
  let s = deltaT === 0 ? shortTerm : rating === 1 ? failure : success;
  const damped = f(lastD + f(f(f(10 - lastD) * f(f(-w[6]) * f(rating - 3))) / 9));
  let d = clamp(f(f(w[7] * f(initDifficulty(w, 4) - damped)) + damped), D_MIN, D_MAX);
  if (nth === 0 && state.stability === 0) {
    const g = Math.min(Math.max(rating, 1), 4);
    s = initStability(w, g);
    d = clamp(initDifficulty(w, g), D_MIN, D_MAX);
  }
  if (rating === 0) { s = lastS; d = lastD; }
  return { stability: clamp(s, S_MIN, S_MAX), difficulty: d };
}

/** fsrs-rs's `memory_state_from_sm2`: a state guessed from an SM-2 ease and interval, for a history cut short. */
function fromSm2(w: number[], easeFactor: number, interval: number, retention: number): MemoryState {
  const decay = f(-w[20]);
  const factor = f(pow(f(0.9), f(1 / decay)) - 1);
  const stability = f(f(f(Math.max(interval, S_MIN)) * factor) / f(pow(f(retention), f(1 / decay)) - 1));
  const difficulty = f(11 - f(f(easeFactor - 1) / f(f(exp(w[8]) * pow(stability, f(-w[9]))) * f(Math.expm1(f(f(1 - retention) * w[10]))))));
  return { stability, difficulty: clamp(difficulty, D_MIN, D_MAX) };
}

const isCramming = (e: ReplayRevlog) => e.type === 3 && e.factor === 0;
const isReset = (e: ReplayRevlog) => e.type === 4 && e.factor === 0;
const hasRating = (e: ReplayRevlog) => e.ease > 0;
const countsForFsrs = (e: ReplayRevlog) => hasRating(e) && !isCramming(e);
/** Whole days from an answer to the next day start, as rslib's `days_elapsed` counts them. */
const daysElapsed = (e: ReplayRevlog, nextDayAtSecs: number) => Math.max(0, Math.trunc((nextDayAtSecs - Math.trunc(e.id / 1000)) / 86400));

/**
 * rslib's `reviews_for_fsrs` (not training): the reviews FSRS reads from a card's log, oldest first, with
 * each one's days since the last, and whether the history is complete (starts with a learning step);
 * undefined when there's none to read.
 */
function reviewsForFsrs(log: ReplayRevlog[], nextDayAtSecs: number, ignoreBeforeMs: number) {
  let entries = [...log];
  let firstOfLastLearn: number | undefined;
  let firstUserGrade: number | undefined;
  let complete = false;
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (isCramming(e)) continue;
    const withinCutoff = e.id > ignoreBeforeMs;
    const interday = e.ivl >= 1 || e.ivl <= -86400;
    if (hasRating(e) && withinCutoff && interday) firstUserGrade = i;
    if (hasRating(e) && e.type === 0) {
      firstOfLastLearn = i;
      complete = true;
    } else if (isReset(e)) {
      if (firstOfLastLearn !== undefined) { complete = true; break; }
      if (firstUserGrade !== undefined) { complete = false; break; }
      return undefined;
    } else if (firstOfLastLearn !== undefined) {
      break;
    }
  }
  if (firstOfLastLearn !== undefined && entries[firstOfLastLearn].id < ignoreBeforeMs && firstOfLastLearn < entries.length - 1) {
    complete = false;
    firstOfLastLearn = undefined;
  }
  if (firstOfLastLearn !== undefined) {
    entries = entries.slice(firstOfLastLearn);
  } else {
    if (firstUserGrade === undefined) return undefined;
    entries = entries.slice(firstUserGrade);
  }
  entries = entries.filter(countsForFsrs);
  if (entries.length === 0) return undefined;
  const reviews = entries.map((e, i) => ({
    rating: e.ease,
    deltaT: i === 0 ? 0 : daysElapsed(entries[i - 1], nextDayAtSecs) - daysElapsed(e, nextDayAtSecs),
  }));
  return { reviews, complete, entries };
}

/** What `memoryStateFromLog` reads besides the log. */
export interface ReplayContext {
  /** The preset's weights as stored (any of fsrs-rs's lengths), f32 as Anki keeps them. */
  weights: number[];
  /** When the collection's next study day starts, in seconds. */
  nextDayAtSecs: number;
  /** The preset's "historical retention" (`sm2Retention`), for a history cut short. */
  historicalRetention: number;
  /** The preset's "Ignore reviews before", in milliseconds (0 for none). */
  ignoreBeforeMs: number;
}

/**
 * A card's memory state from its review log (oldest first), unrounded, with how many reviews it was worked
 * out from (the first one's left out of a history cut short), or undefined when the log holds
 * nothing FSRS can read (no answer since a reset, or only manual rows): Anki then leaves the card with
 * no memory state.
 */
export function memoryStateFromLog(log: ReplayRevlog[], ctx: ReplayContext): (MemoryState & { reviews: number }) | undefined {
  const w = fsrsParameters(ctx.weights);
  const found = reviewsForFsrs(log, ctx.nextDayAtSecs, ctx.ignoreBeforeMs);
  if (!found) return undefined;
  let { reviews } = found;
  let state: MemoryState;
  let start = 0;
  if (found.complete) {
    state = { stability: 0, difficulty: 0 };
  } else {
    // A history cut short starts from the first answer's SM-2 interval and ease, as Anki guesses one.
    const first = found.entries[0];
    const ease = f((first.factor === 0 ? 2500 : first.factor) / 1000);
    state = fromSm2(w, ease, Math.max(first.ivl, 1), f(ctx.historicalRetention));
    // An ease of 1.1 or less was written by FSRS: its difficulty is in it.
    if (ease <= 1.1) state = { ...state, difficulty: f(f(f(ease - f(0.1)) * 9) + 1) };
    reviews = reviews.slice(1);
  }
  if (found.complete) {
    const first = reviews[0];
    const g = first.rating === 0 ? 0 : Math.min(Math.max(first.rating, 1), 4);
    state = g === 0 ? { stability: S_MIN, difficulty: D_MIN } : { stability: clamp(initStability(w, g), S_MIN, S_MAX), difficulty: clamp(initDifficulty(w, g), D_MIN, D_MAX) };
    start = 1;
  }
  for (let i = start; i < reviews.length; i++) state = step(w, reviews[i].deltaT, reviews[i].rating, state, i);
  // How many reviews the history FSRS read has: Anki updates cards fewest first.
  return { ...state, reviews: reviews.length };
}

/** "Ignore reviews before" as Anki reads it: a YYYY-MM-DD date, midnight UTC, in milliseconds (0 for none). */
export function ignoreBeforeMs(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : 0;
}
