import { useEffect } from 'react';
import { saveDeckNewLimit } from '../anki/presetService';
import { answeredToday, deckSlice, goalTarget, goalTurnedOff, type GoalFit, type GoalResult } from '../core/dailyGoal';
import { addCalendarDays, studyDayStart } from '../core/day';
import { PASS_RATE_DAYS } from '../core/forecast';
import { answersFrom } from '../core/stats';
import type { DeckRow } from '../core/deckTree';
import { BUDGET_WEIGHTS, budgetTunedToday, tuneBudgetSteps, type BudgetLevel } from '../core/timeBudget';
import { reviewWrites } from '../core/writeQueue';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { applyTuning, dropGateUnderGoal, queued } from './dailyGoals';
import { maintainedDecks } from '../core/maintaining';
import { loadMaintaining } from './maintainingPref';
import { loadForecastBase } from './useForecast';

/**
 * The daily time budget's phone side (src/core/timeBudget.ts has the rules). The decks in it are tuned
 * together: every deck is played forward, one search finds how many new cards each can have, and each
 * deck's new limit is set as a deck's own goal sets it (`applyTuning`). It runs once each study day
 * (`useDailyGoals`) and at once after any change here, in the same queue as the goals' tunings so none
 * reads what another is still writing.
 */

/** Hands the thread back, so the screen keeps scrolling while the forecast runs. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Tunes the budget now, behind whatever is queued, and returns what was set. */
export function tuneBudgetNow(repo: Repo & AnkiLink): Promise<GoalResult[]> {
  return queued(() => tuneBudgetOnce(repo));
}

/** `tuneBudgetNow` for a caller already in the queue. */
export async function tuneBudgetOnce(repo: Repo & AnkiLink): Promise<GoalResult[]> {
  await reviewWrites.idle();
  const now = new Date();
  const [budget, settings, params, collection] = await Promise.all([repo.ankiTimeBudget(), repo.listDeckSettings(), repo.listDeckParams(), repo.collectionSettings()]);
  if (!budget?.decks.size) return [];
  for (const deck of budget.decks.keys()) await dropGateUnderGoal(repo, deck, settings.get(deck) ?? {});
  const [notes, cards] = await Promise.all([repo.listNotes(), repo.listCards()]);
  const base = await loadForecastBase(repo, { notes, cards, params, now });
  const since = addCalendarDays(studyDayStart(now, collection.dayStartsAtHour), -PASS_RATE_DAYS);
  const [reviews, revlog] = await Promise.all([repo.listReviews(since), repo.ankiReviewLog(since)]);
  const answers = answersFrom({ revlog, reviews, cards });
  const steps = tuneBudgetSteps({ ...base, budget, answers });
  let step = steps.next();
  while (!step.done) { await breathe(); step = steps.next(); }
  const applied: GoalResult[] = [];
  for (const [deck, r] of step.value) {
    const done = await applyTuning(repo, deck, r, answeredToday(answers, deckSlice(base, deck).own, now, collection.dayStartsAtHour));
    if (done) applied.push(done);
  }
  return applied;
}

/** A change to the budget, then the tuning it needs, in the queue so a tuning running now can't set a value for the old one. */
function change(repo: Repo & AnkiLink, job: () => Promise<void>): Promise<void> {
  return queued(async () => { await job(); await tuneBudgetOnce(repo); });
}

/**
 * Tunes the budget once each study day, and again whenever it is out of date for the budget as it is now
 * (a total or a weight changed on another device and synced in, or a language set to Learning or Maintaining), whenever the deck list is counted again
 * (launch, a sync, coming back on a new day), then counts the decks again with what it set. AppContext
 * calls it in one line, beside `useDailyGoals`. A failure is left for the next count.
 */
export function useTimeBudget(repo: (Repo & AnkiLink) | null, decks: DeckRow[], refresh: () => Promise<void>): void {
  useEffect(() => {
    if (!repo) return;
    let live = true;
    (async () => {
      const [budget, settings, collection, maintaining] = await Promise.all([repo.ankiTimeBudget(), repo.listDeckSettings(), repo.collectionSettings(), loadMaintaining(repo)]);
      if (!budget?.decks.size) return;
      const stale = !budgetTunedToday(budget, settings, maintainedDecks(maintaining), new Date(), collection.dayStartsAtHour) || [...budget.decks.keys()].some((d) => settings.get(d)?.gateCap !== undefined);
      if (live && stale && (await tuneBudgetNow(repo).catch(() => [])).length) await refresh();
    })().catch(() => undefined);
    return () => { live = false; };
  }, [repo, decks]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Turns the budget on at a total. A deck in it is added with `addToBudget`. */
export function turnBudgetOn(repo: Repo & AnkiLink, minutes: number): Promise<void> {
  return change(repo, () => repo.setAnkiTimeBudgetTotal(minutes));
}

/** Changes the total. */
export function setBudgetMinutes(repo: Repo & AnkiLink, minutes: number): Promise<void> {
  return change(repo, () => repo.setAnkiTimeBudgetTotal(minutes));
}

/** Changes what the total holds to: every day of the month at or under it, or their average. */
export function setBudgetFit(repo: Repo & AnkiLink, fit: GoalFit): Promise<void> {
  return change(repo, () => repo.setAnkiTimeBudgetFit(fit));
}

/** Puts a deck in the budget at a level, in place of a goal or a gate of its own. A budget has to be on. */
export function addToBudget(repo: Repo & AnkiLink, deck: string, level: BudgetLevel): Promise<void> {
  return change(repo, async () => {
    const settings = (await repo.listDeckSettings()).get(deck) ?? {};
    await repo.saveDeckSettings(deck, { ...settings, dailyGoal: undefined, goalUnit: undefined, goalFit: undefined, gateCap: undefined, goalTuned: undefined, budgetWeight: BUDGET_WEIGHTS[level] });
  });
}

/** Changes a deck's level. */
export function setBudgetLevel(repo: Repo & AnkiLink, deck: string, level: BudgetLevel): Promise<void> {
  return change(repo, async () => {
    const settings = (await repo.listDeckSettings()).get(deck) ?? {};
    await repo.saveDeckSettings(deck, { ...settings, budgetWeight: BUDGET_WEIGHTS[level] });
  });
}

/** Takes a deck out of the budget and puts back the new card limit it had before the budget (`goalTurnedOff`). */
export function removeFromBudget(repo: Repo & AnkiLink, deck: string): Promise<void> {
  return change(repo, () => leave(repo, deck));
}

async function leave(repo: Repo & AnkiLink, deck: string): Promise<void> {
  const [all, params] = await Promise.all([repo.listDeckSettings(), repo.listDeckParams()]);
  const settings = all.get(deck) ?? {};
  const { settings: off, ankiLimit } = goalTurnedOff(settings, goalTarget(deck, settings, params));
  if (ankiLimit !== undefined) await saveDeckNewLimit(repo, deck, ankiLimit);
  await repo.saveDeckSettings(deck, off);
}

/** Turns the budget off: every deck in it gets its own limit back, and the total goes. */
export function turnBudgetOff(repo: Repo & AnkiLink): Promise<void> {
  return queued(async () => {
    const budget = await repo.ankiTimeBudget();
    for (const deck of budget?.decks.keys() ?? []) await leave(repo, deck);
    await repo.setAnkiTimeBudgetTotal(undefined);
  });
}
