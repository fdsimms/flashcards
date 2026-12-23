import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { DEFAULT_COLLECTION_SETTINGS } from '../../src/core/config';
import { goalTurnedOff, MIN_TIMED_NEW_CARDS, MIN_TIMED_REVIEWS, withoutGateUnderGoal, type GoalResult } from '../../src/core/dailyGoal';
import { forecast, passRate } from '../../src/core/forecast';
import type { Answer } from '../../src/core/stats';
import { budgetCandidates, budgetCardLoads, budgetKey, budgetLoads, budgetTunedToday, BUDGET_WEIGHTS, hasGoal, inBudget, levelOf, parseBudgetMinutes, tuneBudget, MAX_BUDGET_MINUTES, type BudgetInput, type TimeBudget } from '../../src/core/timeBudget';
import type { Card, DeckSettings, Note } from '../../src/core/types';
import { NOW, omniNote } from '../support/fixtures';

const H = 4;
let n = 0;
const notesIn = (deck: string, count: number): Note[] => Array.from({ length: count }, () => ({ ...omniNote(), id: `b${n++}`, deck }));
const newCardsOf = (notes: Note[]): Card[] => notes.flatMap((note) => makeCards(note, NOW).filter((c) => c.kind === 'forward'));
/** Review cards due on NOW's study day. */
const reviewsDueToday = (notes: Note[]): Card[] => newCardsOf(notes).map((c) => ({
  ...c,
  sched: { ...c.sched, state: 2, due: new Date(2026, 10, 11, 12).toISOString(), stability: 3, difficulty: 5, scheduledDays: 3, reps: 5, lastReview: new Date(2026, 10, 8, 12).toISOString() },
}));
const reviewAnswer = (cardId: string, secs: number): Answer => ({ cardId, at: new Date(2026, 10, 10, 12), rating: 3, kind: 'review', wasNew: false, takenMs: secs * 1000 });
const learnAnswer = (cardId: string, secs: number): Answer => ({ cardId, at: new Date(2026, 10, 10, 12), rating: 3, kind: 'learn', wasNew: true, takenMs: secs * 1000 });
/** Enough timed answers on a deck's cards for its own averages to be used. */
const timed = (cards: Card[], review: number, fresh: number): Answer[] => [
  ...cards.slice(0, MIN_TIMED_REVIEWS).map((c) => reviewAnswer(c.id, review)),
  ...cards.slice(MIN_TIMED_REVIEWS, MIN_TIMED_REVIEWS + MIN_TIMED_NEW_CARDS).map((c) => learnAnswer(c.id, fresh)),
];

/** No language maintained. */
const NONE = () => false;
const SETTINGS = (...decks: string[]) => new Map(decks.map((d) => [d, { newPerDay: 10, reviewsPerDay: 9999 }]));

function input(decks: Record<string, { notes: Note[]; cards: Card[]; weight: number }>, minutes: number, answers: Answer[]): BudgetInput {
  return {
    budget: { minutes, decks: new Map(Object.entries(decks).map(([d, v]) => [d, v.weight])) },
    notes: Object.values(decks).flatMap((d) => d.notes), cards: Object.values(decks).flatMap((d) => d.cards),
    params: new Map(), collection: { ...DEFAULT_COLLECTION_SETTINGS, dayStartsAtHour: H }, studied: new Map(), startedToday: new Set(),
    settings: SETTINGS(...Object.keys(decks)), maintained: NONE, now: NOW, answers,
  };
}
const peak = (loads: number[]) => Math.max(...loads);

describe('tuneBudget', () => {
  const polski = notesIn('Polski', 300);
  const thai = notesIn('Thai', 300);
  const base = {
    Polski: { notes: polski, cards: newCardsOf(polski), weight: BUDGET_WEIGHTS.normal },
    Thai: { notes: thai, cards: newCardsOf(thai), weight: BUDGET_WEIGHTS.normal },
  };
  const answers = [...timed(base.Polski.cards, 3, 14), ...timed(base.Thai.cards, 3, 14)];

  it('keeps the decks together at or under the total on every day, and no deck could have one more', () => {
    const i = input(base, 40, answers);
    const r = tuneBudget(i);
    expect(r.size).toBe(2);
    const together = budgetLoads([...r.values()]);
    expect(peak(together)).toBeLessThanOrEqual(40.1);
    expect(r.get('Polski')!.value).toBeGreaterThan(0);
    expect(r.get('Polski')).toMatchObject({ unit: 'minutes', goal: 40, over: false, budget: budgetKey(i.budget, NONE) });
    // The value is the most that fits, not just one that does: two more new cards a day in each deck goes over on some day.
    const daysAt = (d: 'Polski' | 'Thai') => {
      const own = base[d];
      const f = forecast({ ...i, notes: own.notes, cards: own.cards, roots: [d], passRate: passRate(answers.filter((a) => own.cards.some((c) => c.id === a.cardId)), NOW, H), days: 30, limits: new Map([[d, { newPerDay: r.get(d)!.value + 2 }]]) });
      return f.days.map((x) => (x.introduced * 14 + (x.scheduled + x.expected - x.introduced) * 3) / 60);
    };
    const [a, b] = [daysAt('Polski'), daysAt('Thai')];
    const over = a.map((v, k) => v + b[k]);
    expect(peak(over)).toBeGreaterThan(40);
  });

  it('shares the new card time by weight: a deck set to More gets about twice the new cards of a deck set to Normal when their cards take as long', () => {
    const r = tuneBudget(input({ ...base, Thai: { ...base.Thai, weight: BUDGET_WEIGHTS.more } }, 40, answers));
    const [thai, polski] = [r.get('Thai')!.value, r.get('Polski')!.value];
    expect(polski).toBeGreaterThan(0);
    expect(Math.abs(thai - 2 * polski)).toBeLessThanOrEqual(1);
  });

  it('gives a deck with little left to start no more than it has, and leaves its room to the others', () => {
    const few = notesIn('Few', 3);
    const withFew = { ...base, Few: { notes: few, cards: newCardsOf(few), weight: BUDGET_WEIGHTS.more } };
    const r = tuneBudget(input(withFew, 40, [...answers, ...timed(withFew.Few.cards, 3, 14)]));
    expect(r.get('Few')!.value).toBeLessThanOrEqual(3);
    // The same two decks without it: with Few's few cards the others get at least as many as they did.
    const without = tuneBudget(input(base, 40, answers));
    expect(r.get('Polski')!.value).toBeGreaterThanOrEqual(without.get('Polski')!.value - 1);
  });

  it('gives a deck whose new cards take longer fewer of them at the same weight, since a weight is time', () => {
    const r = tuneBudget(input(base, 40, [...timed(base.Polski.cards, 3, 14), ...timed(base.Thai.cards, 3, 42)]));
    const [thai, polski] = [r.get('Thai')!.value, r.get('Polski')!.value];
    expect(r.get('Thai')!.seconds).toMatchObject({ review: 3, new: 42 });
    // 42 seconds a card against 14: a third as many, to within the rounding of whole cards.
    expect(Math.abs(thai - polski / 3)).toBeLessThanOrEqual(1);
    expect(thai).toBeGreaterThan(0);
  });

  it('turns new cards off in every deck when the reviews alone go over the total, and says so', () => {
    const due = notesIn('Due', 60);
    const fresh = notesIn('Fresh', 100);
    const decks = {
      Due: { notes: due, cards: reviewsDueToday(due), weight: BUDGET_WEIGHTS.normal },
      Fresh: { notes: fresh, cards: newCardsOf(fresh), weight: BUDGET_WEIGHTS.normal },
    };
    const r = tuneBudget(input(decks, 2, timed(decks.Due.cards, 10, 30)));
    for (const d of ['Due', 'Fresh']) expect(r.get(d)).toMatchObject({ value: 0, newToday: 0, over: true });
    expect(budgetLoads([...r.values()])[0]).toBe(10);
  });

  it("says which deck's own review limit is what keeps its new cards out", () => {
    const due = notesIn('Polski', 120);
    const fresh = notesIn('Polski', 300);
    const decks = {
      Polski: { notes: [...due, ...fresh], cards: [...reviewsDueToday(due), ...newCardsOf(fresh)], weight: BUDGET_WEIGHTS.normal },
      Thai: base.Thai,
    };
    const settings = new Map([['Polski', { newPerDay: 10, reviewsPerDay: 60 }], ['Thai', { newPerDay: 10, reviewsPerDay: 9999 }]]);
    const r = tuneBudget({ ...input(decks, 30, []), settings });
    // 30 minutes at the default 8 seconds is 225 reviews.
    expect(r.get('Polski')!.reviewLimit).toEqual({ limit: 60, raiseTo: 220 });
    expect(r.get('Thai')!.reviewLimit).toBeUndefined();
  });

  it('says which deck has tiers whose limits keep its new cards out', () => {
    const tiers = ['Polski::Tier 1', 'Polski::Tier 2'];
    const fresh = tiers.flatMap((d) => notesIn(d, 150));
    const decks = { Polski: { notes: fresh, cards: newCardsOf(fresh), weight: BUDGET_WEIGHTS.normal }, Thai: base.Thai };
    const settings = new Map<string, DeckSettings>([...['Polski', 'Thai'].map((d) => [d, { newPerDay: 10, reviewsPerDay: 9999 }] as const), ...tiers.map((d) => [d, { newPerDay: 1 }] as const)]);
    const r = tuneBudget({ ...input(decks, 30, []), settings });
    expect(r.get('Polski')!.subdeckLimits?.decks).toEqual(tiers.map((deck) => ({ deck, limit: 1 })));
    expect(r.get('Thai')!.subdeckLimits).toBeUndefined();
  });

  it('has nothing to tune for a budget with no decks', () => {
    expect(tuneBudget(input({}, 30, [])).size).toBe(0);
  });
});

describe('a deck in the budget whose language is being maintained', () => {
  const polski = notesIn('Polski', 200);
  const thai = notesIn('Thai', 200);
  const decks = {
    Polski: { notes: polski, cards: newCardsOf(polski), weight: BUDGET_WEIGHTS.normal },
    Thai: { notes: thai, cards: newCardsOf(thai), weight: BUDGET_WEIGHTS.normal },
  };
  const answers = [...timed(decks.Polski.cards, 3, 14), ...timed(decks.Thai.cards, 3, 14)];

  it('gets no new cards, and leaves their time to the others', () => {
    const both = tuneBudget(input(decks, 30, answers));
    const one = tuneBudget({ ...input(decks, 30, answers), maintained: (d) => d === 'Polski' });
    expect(one.get('Polski')).toMatchObject({ value: 0, newToday: 0, maintained: true, over: false });
    expect(one.get('Thai')!.value).toBeGreaterThan(both.get('Thai')!.value);
    expect(one.get('Thai')).not.toHaveProperty('maintained');
    expect(peak(budgetLoads([...one.values()]))).toBeLessThanOrEqual(30.1);
  });

  it('has the whole budget worked out again when a language is set to Maintaining or back', () => {
    const { budget } = input(decks, 30, answers);
    expect(budgetKey(budget, (d) => d === 'Polski')).not.toBe(budgetKey(budget, NONE));
    expect(budgetKey(budget, (d) => d === 'Deutsch')).toBe(budgetKey(budget, NONE));
  });
});

describe('the budget as settings and keys', () => {
  const budget: TimeBudget = { minutes: 45, decks: new Map([['Thai', 2], ['Polski', 1]]) };
  const tuned = (over: Partial<GoalResult> = {}): GoalResult => ({ unit: 'minutes', day: '2026-11-11', goal: 45, value: 5, newToday: 5, loads: [30], over: false, budget: budgetKey(budget, NONE), ...over });

  it('keys the whole budget, whatever order its decks were added in, and changes with the total or any weight', () => {
    expect(budgetKey(budget, NONE)).toBe(budgetKey({ minutes: 45, decks: new Map([['Polski', 1], ['Thai', 2]]) }, NONE));
    expect(budgetKey({ ...budget, minutes: 50 }, NONE)).not.toBe(budgetKey(budget, NONE));
    expect(budgetKey({ ...budget, decks: new Map([['Thai', 4], ['Polski', 1]]) }, NONE)).not.toBe(budgetKey(budget, NONE));
    expect(budgetKey({ ...budget, decks: new Map([['Thai', 2]]) }, NONE)).not.toBe(budgetKey(budget, NONE));
  });

  it('is current only when every deck was tuned today for the budget as it is now', () => {
    const settings = new Map<string, DeckSettings>([['Thai', { budgetWeight: 2, goalTuned: tuned() }], ['Polski', { budgetWeight: 1, goalTuned: tuned() }]]);
    expect(budgetTunedToday(budget, settings, NONE, NOW, H)).toBe(true);
    // 2 AM on the 12th is still the 11th's study day.
    expect(budgetTunedToday(budget, settings, NONE, new Date(2026, 10, 12, 2), H)).toBe(true);
    expect(budgetTunedToday(budget, settings, NONE, new Date(2026, 10, 12, 12), H)).toBe(false);
    expect(budgetTunedToday({ ...budget, minutes: 60 }, settings, NONE, NOW, H)).toBe(false);
    expect(budgetTunedToday(budget, new Map([...settings, ['Polski', { budgetWeight: 1 }]]), NONE, NOW, H)).toBe(false);
    // A deck tuned for its own goal before it joined is not tuned for the budget.
    expect(budgetTunedToday(budget, new Map([...settings, ['Polski', { budgetWeight: 1, goalTuned: tuned({ budget: undefined }) }]]), NONE, NOW, H)).toBe(false);
  });

  it('adds each deck’s days up for the budget’s own chart', () => {
    expect(budgetLoads([tuned({ loads: [10, 12.5] }), tuned({ loads: [20, 7.5] })])).toEqual([30, 20]);
    expect(budgetLoads([])).toEqual([]);
    expect(budgetCardLoads([tuned({ cardLoads: [10, 12] }), tuned({ cardLoads: [20, 7] })])).toEqual([30, 19]);
    // One tuning saved before card counts leaves the total unknown rather than short.
    expect(budgetCardLoads([tuned({ cardLoads: [10] }), tuned()])).toBeUndefined();
  });

  it('counts a deck in the budget as having a goal, which a gate can’t be set beside', () => {
    expect(inBudget({ budgetWeight: 2 })).toBe(true);
    expect(hasGoal({ budgetWeight: 2 })).toBe(true);
    expect(hasGoal({ dailyGoal: 30 })).toBe(true);
    expect(hasGoal({ gateCap: 5 })).toBe(false);
    expect(withoutGateUnderGoal({ budgetWeight: 2, gateCap: 5, goalTuned: tuned() })).toEqual({ budgetWeight: 2, gateCap: undefined, goalTuned: undefined });
  });

  it('is left with the deck’s own limit put back when a deck is taken out of the budget', () => {
    const inIt: DeckSettings = { budgetWeight: 2, goalTuned: tuned(), goalReplaced: 12 };
    expect(goalTurnedOff(inIt, 'anki')).toEqual({ settings: { budgetWeight: undefined, dailyGoal: undefined, goalUnit: undefined, goalTuned: undefined }, ankiLimit: 12 });
  });

  it('names a weight’s level, whatever another version wrote', () => {
    expect([1, 2, 4].map(levelOf)).toEqual(['less', 'normal', 'more']);
    expect([0.5, 3, 8].map(levelOf)).toEqual(['less', 'normal', 'more']);
  });

  it('takes a whole number of minutes in range and refuses anything else with the reason', () => {
    expect(parseBudgetMinutes(' 45 ')).toEqual({ minutes: 45 });
    for (const bad of ['', '0', '12.5', 'abc', String(MAX_BUDGET_MINUTES + 1)]) {
      expect(parseBudgetMinutes(bad)).toEqual({ error: `Enter a whole number of minutes from 1 to ${MAX_BUDGET_MINUTES}.` });
    }
  });
});

describe('budgetCandidates', () => {
  const row = (deck: string, over: { filtered?: boolean; cards?: number; total?: number } = {}) => ({ deck, total: 5, ...over });
  const rows = [row('Languages'), row('Languages::Polski'), row('Languages::Thai'), row('Trivia'), row('Empty', { cards: 0, total: 0 }), row('Filtered Deck 1', { filtered: true }), row('Languagesish')];

  it('offers every deck the budget can set that has something in it, when nothing is in the budget yet', () => {
    expect(budgetCandidates(rows, undefined, () => true)).toEqual(['Languages', 'Languages::Polski', 'Languages::Thai', 'Trivia', 'Languagesish']);
  });

  it('leaves out a deck that overlaps one in the budget, a parent or a child, but not one that only starts the same way', () => {
    const budget: TimeBudget = { minutes: 45, decks: new Map([['Languages::Polski', 2]]) };
    expect(budgetCandidates(rows, budget, () => true)).toEqual(['Languages::Thai', 'Trivia', 'Languagesish']);
    expect(budgetCandidates(rows, { minutes: 45, decks: new Map([['Languages', 2]]) }, () => true)).toEqual(['Trivia', 'Languagesish']);
  });

  it('leaves out a deck the budget can’t set', () => {
    expect(budgetCandidates(rows, undefined, (d) => d !== 'Trivia')).not.toContain('Trivia');
  });
});

describe('a budget held to the average', () => {
  const polski = notesIn('Polski', 300);
  const thai = notesIn('Thai', 300);
  const base = {
    Polski: { notes: polski, cards: newCardsOf(polski), weight: BUDGET_WEIGHTS.normal },
    Thai: { notes: thai, cards: newCardsOf(thai), weight: BUDGET_WEIGHTS.normal },
  };
  const answers = [...timed(base.Polski.cards, 3, 14), ...timed(base.Thai.cards, 3, 14)];
  const mean = (loads: number[]) => loads.reduce((n, v) => n + v, 0) / loads.length;

  it('gives the decks more new cards than every day, keeps the average at the total, and lets the busiest day run over', () => {
    const every = input(base, 12, answers);
    const avg = { ...every, budget: { ...every.budget, fit: 'average' as const } };
    const a = tuneBudget(every);
    const b = tuneBudget(avg);
    expect(b.get('Polski')!.value).toBeGreaterThan(a.get('Polski')!.value);
    expect(b.get('Polski')).toMatchObject({ fit: 'average', over: false, budget: budgetKey(avg.budget, NONE) });
    expect(a.get('Polski')!.fit).toBeUndefined();
    const together = budgetLoads([...b.values()]);
    expect(mean(together)).toBeLessThanOrEqual(12.1);
    expect(peak(together)).toBeGreaterThan(12);
  });

  it('is a different budget from the same one held to every day, so tunings are worked out again', () => {
    const budget: TimeBudget = { minutes: 45, decks: new Map([['Thai', 2]]) };
    expect(budgetKey({ ...budget, fit: 'average' }, NONE)).not.toBe(budgetKey(budget, NONE));
    // An explicit ceiling is the default: a tuning stamped before the average existed stays current.
    expect(budgetKey({ ...budget, fit: 'ceiling' }, NONE)).toBe(budgetKey(budget, NONE));
  });
});
