import { studyDayKey } from './day';
import { isInDeck } from './deckTree';
import { averagedDays, deckSeconds, deckSlice, goalLoad, heldByLimits, MAX_DAILY_MINUTES, newCardCeiling, playDeck, type GoalBase, type GoalFit, type GoalResult, type GoalRun, type GoalSeconds } from './dailyGoal';
import { passRate } from './forecast';
import { skillCardIds } from './skillTag';
import { atOnce } from './slices';
import type { Answer } from './stats';
import type { DeckSettings } from './types';

/**
 * The daily time budget (Settings, Decks and cards): one total of minutes a day across a set of decks,
 * instead of a goal for each. Reviews come first and are never held back: each deck is played forward as
 * its own forecast, and what the budget leaves after every deck's reviews goes to new cards, shared out by
 * a weight per deck. Like a deck's own minutes goal (`src/core/dailyGoal.ts`) it only ever sets each deck's
 * daily new card limit, and it prices a day with each deck's own times (`deckSeconds`).
 *
 * A weight is a share of the new card time, not of the new card count: one number is searched for, not one
 * per deck, and deck d gets `lambda * weight(d)` seconds of new cards a day, which is
 * `lambda * weight(d) / secondsPerNewCard(d)` of them (up to what it has left to start). So two decks at the
 * same weight spend the same minutes on new cards, and the one whose cards take twice as long gets half as
 * many. The search takes the largest whole `lambda` for which every one of the next `GOAL_DAYS` days, summed
 * over the decks, stays at or under the total. A deck that has few cards left stops growing and leaves its
 * room to the others. If the reviews alone are over the total on some day (`over`), no deck in the budget
 * gets new cards. The total holds every one of those days to it by default (`GoalFit` `ceiling`), or only their
 * average while new cards are coming in (`TimeBudget.fit`, `average`, `averagedDays`), as a deck's own goal can (`src/core/dailyGoal.ts`): some days then run over.
 *
 * A change to the total, a deck's weight or which decks are in it changes every deck's share, so each deck's
 * tuning is stamped with a key for the whole budget (`budgetKey`) and is current only while that key and the
 * study day match (`budgetTunedToday`). A deck in a language being maintained (src/core/maintaining.ts) gets no
 * new cards, so its reviews still take their minutes and the rest of the new card time goes to the other decks. That
 * is part of the key too. Its own limit is left as it is, for when it's being learned again.
 */

/** The weights Deck options and the budget screen offer. Stored as the number, so a later level needs no migration. */
export const BUDGET_WEIGHTS = { less: 1, normal: 2, more: 4 } as const;
export type BudgetLevel = keyof typeof BUDGET_WEIGHTS;
export const BUDGET_LEVELS: BudgetLevel[] = ['less', 'normal', 'more'];
/** What a deck added to the budget starts at: an equal share with the others added the same way. */
export const DEFAULT_BUDGET_LEVEL: BudgetLevel = 'normal';
/** The largest weight a stored value may have; anything outside 1 to this is not a weight. */
export const MAX_BUDGET_WEIGHT = 16;
/** What the total starts at when the budget is turned on: a number nobody has typed. */
export const DEFAULT_BUDGET_MINUTES = 45;
/** The total's own largest value: all of a day. */
export const MAX_BUDGET_MINUTES = MAX_DAILY_MINUTES;
/** A search never tries more values of lambda than this, so a budget that doesn't settle can't run on. */
const MAX_TRIALS = 24;

/** The nearest level to a stored weight, so a weight another version wrote still shows as something. */
export function levelOf(weight: number): BudgetLevel {
  return weight <= BUDGET_WEIGHTS.less ? 'less' : weight < BUDGET_WEIGHTS.more ? 'normal' : 'more';
}

/** The budget: the total, and the weight of each deck in it by deck name. */
export interface TimeBudget {
  minutes: number;
  decks: Map<string, number>;
  /** What the total holds to: absent is every day of the month at or under it, `average` their average. */
  fit?: GoalFit;
}

/** Whether `deck`'s settings put it in the budget. */
export const inBudget = (settings: DeckSettings | undefined): boolean => settings?.budgetWeight !== undefined;

/** Whether a deck's new card limit is set by a goal of its own or by the budget: either way Franki sets it each study day. */
export const hasGoal = (settings: DeckSettings | undefined): boolean => settings?.dailyGoal !== undefined || inBudget(settings);

/** A key for the whole budget as tunings were worked out for it: the total, what it holds to, every deck's weight and which of them are maintained. */
export function budgetKey(b: TimeBudget, maintained: (deck: string) => boolean): string {
  const decks = [...b.decks].sort(([a], [c]) => (a < c ? -1 : a > c ? 1 : 0)).map(([deck, weight]) => `${deck}=${weight}${maintained(deck) ? ' maintaining' : ''}`);
  // Left out for the default, so a tuning stamped before the average existed is still current.
  return [String(b.minutes), ...(b.fit === 'average' ? ['average'] : []), ...decks].join('|');
}

/** The total typed on the budget screen, or why it can't be used. Refused inline, never changed into another number. */
export function parseBudgetMinutes(text: string): { minutes: number } | { error: string } {
  const t = text.trim();
  const minutes = Number(t);
  if (!/^\d+$/.test(t) || minutes < 1 || minutes > MAX_BUDGET_MINUTES) return { error: `Enter a whole number of minutes from 1 to ${MAX_BUDGET_MINUTES}.` };
  return { minutes };
}

/** Whether every deck in the budget has been tuned today for the budget as it is now. */
export function budgetTunedToday(budget: TimeBudget, settings: Map<string, DeckSettings>, maintained: (deck: string) => boolean, now: Date, dayStartsAtHour: number): boolean {
  const key = budgetKey(budget, maintained);
  const day = studyDayKey(now, dayStartsAtHour);
  return [...budget.decks.keys()].every((deck) => {
    const t = settings.get(deck)?.goalTuned;
    return !!t && t.budget === key && t.day === day;
  });
}

/** The minutes a day the decks' tunings expect together, today first: each deck's days added up. */
export function budgetLoads(results: GoalResult[]): number[] {
  const days = Math.max(0, ...results.map((r) => r.loads.length));
  return Array.from({ length: days }, (_, i) => Math.round(results.reduce((n, r) => n + (r.loads[i] ?? 0), 0) * 10) / 10);
}

/** The cards a day the decks' tunings expect together, today first; undefined when any tuning predates card counts. */
export function budgetCardLoads(results: GoalResult[]): number[] | undefined {
  if (results.some((r) => !r.cardLoads)) return undefined;
  const days = Math.max(0, ...results.map((r) => r.cardLoads!.length));
  return Array.from({ length: days }, (_, i) => results.reduce((n, r) => n + (r.cardLoads![i] ?? 0), 0));
}

/**
 * The decks that could join the budget, in the deck list's order: ones the budget can set (`canSet`, an Anki
 * deck that isn't filtered) with something in them, that aren't in it already, and don't overlap one that
 * is. A deck and its own subdeck overlap, since the parent's forecast already holds the child's cards, and
 * counting both would count those cards twice.
 */
export function budgetCandidates(rows: { deck: string; filtered?: boolean; cards?: number; total: number }[], budget: TimeBudget | undefined, canSet: (deck: string) => boolean): string[] {
  const members = [...(budget?.decks.keys() ?? [])];
  return rows
    .filter((r) => !r.filtered && (r.cards ?? r.total) > 0 && canSet(r.deck) && !members.some((m) => isInDeck(r.deck, m) || isInDeck(m, r.deck)))
    .map((r) => r.deck);
}

export interface BudgetInput extends GoalBase {
  budget: TimeBudget;
  /** Every answer on record from at least `PASS_RATE_DAYS` back; a deck's own set its pass rate and its times. */
  answers: Answer[];
}

/**
 * The search, an answer at a time so a screen can hand the thread back as it goes. The return value
 * is each deck's tuning, by deck name; empty for a budget with no decks.
 */
export function* tuneBudgetSteps(input: BudgetInput): Generator<void, Map<string, GoalResult>> {
  const { budget, now } = input;
  const h = input.collection.dayStartsAtHour;
  const total = budget.minutes;
  const key = budgetKey(budget, input.maintained);
  const skill = skillCardIds(input.notes, input.cards);
  const members: { deck: string; weight: number; base: GoalBase; rate: number; seconds: GoalSeconds; ceiling: number }[] = [];
  for (const [deck, weight] of budget.decks) {
    yield;
    const { notes, cards, own } = deckSlice(input, deck);
    const answers = input.answers.filter((a) => own.has(a.cardId));
    const seconds = deckSeconds(input.answers, own, skill, now, h);
    members.push({ deck, weight, base: { ...input, notes, cards }, rate: passRate(answers, now, h), seconds, ceiling: input.maintained(deck) ? 0 : newCardCeiling(cards, total, seconds, total) });
  }
  const results = new Map<string, GoalResult>();
  if (!members.length) return results;

  type Run = GoalRun;
  const runs = new Map<string, Run>();
  function* run(m: (typeof members)[number], newPerDay: number): Generator<void, Run> {
    const id = `${m.deck}\u0000${newPerDay}`;
    const done = runs.get(id);
    if (done) return done;
    const r = yield* playDeck(m.base, m.deck, m.rate, m.seconds, newPerDay);
    runs.set(id, r);
    return r;
  }
  const limitAt = (m: (typeof members)[number], lambda: number) => Math.min(m.ceiling, Math.floor((lambda * m.weight) / m.seconds.new));
  /** Every deck's days at a lambda. */
  function* playAll(lambda: number): Generator<void, Map<string, Run>> {
    const each = new Map<string, Run>();
    for (const m of members) each.set(m.deck, yield* run(m, limitAt(m, lambda)));
    return each;
  }
  /** Every deck's days added up, of the loads or the new cards. */
  const together = (each: Map<string, Run>, pick: (r: Run) => number[]) => {
    const days = Math.max(...[...each.values()].map((r) => pick(r).length));
    return Array.from({ length: days }, (_, i) => [...each.values()].reduce((n, r) => n + (pick(r)[i] ?? 0), 0));
  };
  const fits = function* (lambda: number): Generator<void, boolean> {
    const each = yield* playAll(lambda);
    // Held to the total as its fit says: the busiest day, or the average while new cards are coming in.
    return goalLoad(together(each, (r) => r.loads), budget.fit ?? 'ceiling', together(each, (r) => r.introduced)) <= total;
  };
  const finish = function* (lambda: number, over: boolean): Generator<void, Map<string, GoalResult>> {
    const each = yield* playAll(lambda);
    const averaged = budget.fit === 'average' ? { fit: budget.fit, averagedDays: averagedDays(together(each, (r) => r.introduced)) } : {};
    for (const m of members) {
      const r = each.get(m.deck)!;
      const held = over ? {} : yield* heldByLimits({ base: m.base, deck: m.deck, rate: m.rate, seconds: m.seconds, goal: total, newPerDay: limitAt(m, lambda), run: r });
      results.set(m.deck, {
        unit: 'minutes', ...averaged, seconds: m.seconds, budget: key, day: studyDayKey(now, h), goal: total, value: limitAt(m, lambda),
        newToday: r.newToday, loads: r.loads.map((v) => Math.round(v * 10) / 10), ...(r.cardLoads ? { cardLoads: r.cardLoads } : {}), over,
        ...held,
        ...(input.maintained(m.deck) ? { maintained: true as const } : {}),
      });
    }
    return results;
  };

  if (!(yield* fits(0))) return yield* finish(0, true);
  // The search only needs to look where the answer can be. The new cards alone, at a lambda, take
  // `newSeconds(lambda)` a day; once that passes the total no larger lambda can fit, however few reviews there
  // are. It is plain arithmetic, so it costs no forecasts, and it brings the search from thousands of values
  // of lambda to a few hundred. Doubled, since a day's new cards can be fewer than the limit (a review limit
  // reached) and so cost less than this says.
  const newSeconds = (lambda: number) => members.reduce((n, m) => n + limitAt(m, lambda) * m.seconds.new, 0);
  const ceilingLambda = Math.max(...members.map((m) => Math.ceil((m.ceiling * m.seconds.new) / m.weight)));
  let lo = 0;
  let top = ceilingLambda;
  while (top - lo > 1) {
    const mid = Math.floor((lo + top) / 2);
    if (newSeconds(mid) > total * 60) top = mid;
    else lo = mid;
  }
  const hi = Math.min(ceilingLambda, 2 * top);
  // Only when every deck at its ceiling could fit is there a chance the top of the range is the answer.
  if (newSeconds(hi) <= total * 60 && (yield* fits(hi))) return yield* finish(hi, false);
  let good = 0;
  let bad = hi;
  // Each forecast is a deck played forward a month, so the search stops as soon as no deck's limit can differ by
  // more than a card within what is left (a finer lambda is a difference nobody could see), not at one second of lambda.
  const settled = () => members.every((m) => limitAt(m, bad) - limitAt(m, good) <= 1);
  for (let trials = 0; bad - good > 1 && !settled() && trials < MAX_TRIALS; trials++) {
    const mid = Math.floor((good + bad) / 2);
    if (yield* fits(mid)) good = mid;
    else bad = mid;
  }
  return yield* finish(good, false);
}

/** The whole search at once (tests; a screen runs `tuneBudgetSteps` in slices). */
export function tuneBudget(input: BudgetInput): Map<string, GoalResult> {
  return atOnce(tuneBudgetSteps(input));
}
