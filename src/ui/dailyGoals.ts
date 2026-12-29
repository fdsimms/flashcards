import { useEffect } from 'react';
import { deckNewLimitOf, saveDeckNewLimit } from '../anki/presetService';
import { addCalendarDays, studyDayStart } from '../core/day';
import { answeredToday, deckSlice, goalFitOf, goalTarget, goalTurnedOff, goalUnitOf, keptMaintaining, neverRaisedToday, tunedToday, tuneSteps, withoutGateUnderGoal, withTuning, type GoalResult } from '../core/dailyGoal';
import { budgetKey } from '../core/timeBudget';
import type { DeckRow } from '../core/deckTree';
import type { DeckSettings } from '../core/types';
import { PASS_RATE_DAYS } from '../core/forecast';
import { answersFrom } from '../core/stats';
import { handBack, inSlices } from '../core/slices';
import { reviewWrites } from '../core/writeQueue';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { maintainedDecks } from '../core/maintaining';
import { loadMaintaining } from './maintainingPref';
import { loadForecastBase } from './useForecast';

/**
 * The daily goal's phone side (src/core/dailyGoal.ts has the rules): once each study day, each deck
 * with a goal is tuned, and what the tuning chose is set (the deck's own daily new limit) and kept
 * for Deck options to show. AppContext calls `useDailyGoals` in one line; Deck
 * options calls `tuneDeck` when the goal is changed, so the new value shows at once.
 *
 * Tuning plays a month forward several times, so it hands the thread back every few milliseconds (`inSlices`),
 * and takes one deck at a time. It isn't held while a card is up in Review, as counting the decks is
 * (src/core/cardUp.ts): tuned after answers were given, a deck gets no more new cards today (`neverRaisedToday`).
 */

/** One tuning at a time: each reads the collection after the one before has written its value. */
let running: Promise<unknown> = Promise.resolve();

/**
 * Tunes a deck to its goal and sets what the tuning chose. Undefined when the deck has no goal, or
 * nothing a goal can set (`goalTarget`), or its goal changed while it ran (the next run has it).
 */
export function tuneDeck(repo: Repo & AnkiLink, deck: string): Promise<GoalResult | undefined> {
  return queued(() => tuneOnce(repo, deck));
}

/** Runs a job after the ones before it, so each tuning reads what the one before wrote. A failure doesn't stop the queue. */
export function queued<T>(job: () => Promise<T>): Promise<T> {
  const run = running.then(job, job);
  running = run.catch(() => undefined);
  return run;
}

/** `tuneDeck` for a caller already in the queue. */
export async function tuneOnce(repo: Repo & AnkiLink, deck: string): Promise<GoalResult | undefined> {
  await reviewWrites.idle();
  const now = new Date();
  const [settings, params, collection] = await Promise.all([repo.listDeckSettings(), repo.listDeckParams(), repo.collectionSettings()]);
  const goal = settings.get(deck)?.dailyGoal;
  if (goal === undefined || !goalTarget(deck, settings.get(deck), params)) return undefined;
  // A maintained language takes no new cards, so there is nothing to set until it's learned again.
  if (maintainedDecks(await loadMaintaining(repo))(deck)) return undefined;
  await dropGateUnderGoal(repo, deck, settings.get(deck) ?? {});
  const [notes, cards] = await Promise.all([repo.listNotes(), repo.listCards()]);
  const base = await loadForecastBase(repo, { notes, cards, params, now });
  const since = addCalendarDays(studyDayStart(now, collection.dayStartsAtHour), -PASS_RATE_DAYS);
  const [reviews, revlog] = await Promise.all([repo.listReviews(since), repo.ankiReviewLog(since)]);
  await handBack();
  const answers = answersFrom({ revlog, reviews, cards });
  const tuned = await inSlices(tuneSteps({ ...base, deck, goal, unit: goalUnitOf(settings.get(deck)), fit: goalFitOf(settings.get(deck)), answers }));
  return applyTuning(repo, deck, tuned, answeredToday(answers, deckSlice(base, deck).own, now, collection.dayStartsAtHour));
}

/** A deck with a goal and a gate both on (set before they excluded each other) keeps the goal: the gate's cap is dropped. */
export async function dropGateUnderGoal(repo: Repo & AnkiLink, deck: string, settings: DeckSettings): Promise<DeckSettings> {
  const fixed = withoutGateUnderGoal(settings);
  if (fixed !== settings) await repo.saveDeckSettings(deck, fixed);
  return fixed;
}

/**
 * Sets what a tuning chose, read against the deck's settings as they are now: a goal changed or
 * turned off while it ran (on Deck options, or by a sync) is left for the next run, rather than
 * set to a value worked out for another goal.
 */
export async function applyTuning(repo: Repo & AnkiLink, deck: string, tuned: GoalResult, today: ReturnType<typeof answeredToday>): Promise<GoalResult | undefined> {
  const [all, params] = await Promise.all([repo.listDeckSettings(), repo.listDeckParams()]);
  let r = tuned;
  const settings = all.get(deck) ?? {};
  const target = goalTarget(deck, settings, params);
  // A budget tuning is for the whole budget as it was, so it is dropped when the total or any weight changed while it ran.
  const budget = r.budget !== undefined ? await repo.ankiTimeBudget() : undefined;
  const maintained = maintainedDecks(await loadMaintaining(repo));
  const current = r.budget !== undefined
    ? settings.budgetWeight !== undefined && budget !== undefined && budgetKey(budget, maintained) === r.budget
    : !maintained(deck) && settings.dailyGoal === r.goal && goalUnitOf(settings) === (r.unit ?? 'cards') && goalFitOf(settings) === (r.fit ?? 'ceiling');
  if (!current || !target) return undefined;
  if (r.maintained) {
    await repo.saveDeckSettings(deck, keptMaintaining(settings, r));
    return r;
  }
  r = neverRaisedToday(settings.goalTuned, r, today);
  // What's there before the first tuning is kept, to put back when the goal is turned off (`goalTurnedOff`).
  // Already kept (an earlier tuning here, or on another device): `withTuning` keeps it, so the collection isn't read again.
  const replaced = settings.goalReplaced !== undefined ? settings.goalReplaced : target === 'anki' ? await deckNewLimitOf(repo, deck) : settings.newPerDay ?? null;
  if (target === 'anki') await saveDeckNewLimit(repo, deck, r.value);
  await repo.saveDeckSettings(deck, withTuning(settings, r, target, replaced));
  return r;
}

/**
 * Turns a deck's goal off and puts back what its tuning replaced (`goalTurnedOff`): in the queue with
 * the tunings, so one still running can't set its value after, and read against the settings as they
 * are now.
 */
export function turnGoalOff(repo: Repo & AnkiLink, deck: string): Promise<void> {
  return queued(() => turnOffOnce(repo, deck));
}

async function turnOffOnce(repo: Repo & AnkiLink, deck: string): Promise<void> {
  const [all, params] = await Promise.all([repo.listDeckSettings(), repo.listDeckParams()]);
  const settings = all.get(deck) ?? {};
  const { settings: off, ankiLimit } = goalTurnedOff(settings, goalTarget(deck, settings, params));
  if (ankiLimit !== undefined) await saveDeckNewLimit(repo, deck, ankiLimit);
  await repo.saveDeckSettings(deck, off);
}

/**
 * Tunes every deck whose goal hasn't been tuned this study day (or has changed since), whenever the
 * deck list is counted again (launch, a sync, coming back on a new day), then counts the decks
 * again with what it set. A failure is left for the next count, and Deck options shows the last
 * tuning that worked.
 */
export function useDailyGoals(repo: (Repo & AnkiLink) | null, decks: DeckRow[], refresh: () => Promise<void>): void {
  useEffect(() => {
    if (!repo) return;
    let live = true;
    (async () => {
      const [settings, collection, maintaining] = await Promise.all([repo.listDeckSettings(), repo.collectionSettings(), loadMaintaining(repo)]);
      const now = new Date();
      const maintained = maintainedDecks(maintaining);
      const due = [...settings].filter(([d, s]) => s.dailyGoal !== undefined && !maintained(d) && (s.gateCap !== undefined || !tunedToday(s, now, collection.dayStartsAtHour))).map(([d]) => d);
      let changed = false;
      for (const deck of due) {
        if (!live) return;
        if (await tuneDeck(repo, deck).catch(() => undefined)) changed = true;
      }
      if (changed && live) await refresh();
    })().catch(() => undefined);
    return () => { live = false; };
  }, [repo, decks]); // eslint-disable-line react-hooks/exhaustive-deps
}
