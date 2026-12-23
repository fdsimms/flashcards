import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { DEFAULT_COLLECTION_SETTINGS } from '../../src/core/config';
import { answerTimes, DEFAULT_NEW_SECONDS, DEFAULT_REVIEW_SECONDS, GOAL_DAYS, goalFitOf, goalSeconds, goalTarget, goalUnitOf, MAX_DAILY_GOAL, MAX_DAILY_MINUTES, MIN_TIMED_NEW_CARDS, MIN_TIMED_REVIEWS, MIN_TIMED_SKILL_REVIEWS, MIN_AVERAGED_DAYS, MIN_BORROWED, averagedDays, deckSeconds, meanLoad, parseDailyGoal, studyPace, tune, tunedToday, goalTurnedOff, withoutGateUnderGoal, withTuning, keptMaintaining, neverRaisedToday, answeredToday, limitHold, type GoalInput, type GoalResult } from '../../src/core/dailyGoal';
import type { Answer } from '../../src/core/stats';
import { forecast, passRate } from '../../src/core/forecast';
import type { Card, DeckParams, DeckSettings, Note } from '../../src/core/types';
import { DEFAULT_VACATION } from '../../src/core/vacation';
import { NOW, omniNote } from '../support/fixtures';

const H = 4;
let n = 0;

function notesIn(deck: string, count: number): Note[] {
  return Array.from({ length: count }, () => ({ ...omniNote(), id: `g${n++}`, deck }));
}
function newCardsOf(notes: Note[]): Card[] {
  return notes.flatMap((note) => makeCards(note, NOW).filter((c) => c.kind === 'forward'));
}
/** Review cards due on NOW's study day, with a few days of stability behind them. */
function reviewsDueToday(notes: Note[]): Card[] {
  return newCardsOf(notes).map((c) => ({
    ...c,
    sched: { ...c.sched, state: 2, due: new Date(2026, 10, 11, 12).toISOString(), stability: 3, difficulty: 5, scheduledDays: 3, reps: 5, lastReview: new Date(2026, 10, 8, 12).toISOString() },
  }));
}
function inputFor(deck: string, goal: number, notes: Note[], cards: Card[], settings: Map<string, DeckSettings>): GoalInput {
  return {
    deck, goal, unit: 'cards', fit: 'ceiling', notes, cards, params: new Map(), collection: { ...DEFAULT_COLLECTION_SETTINGS, dayStartsAtHour: H },
    studied: new Map(), startedToday: new Set(), settings, maintained: () => false, now: NOW, answers: [],
  };
}
const peak = (loads: number[]) => Math.max(...loads);
/** The day loads the forecast gives the deck at a new card limit, as the search plays them. */
function loadsAtNewLimit(i: GoalInput, newPerDay: number): number[] {
  const f = forecast({ ...i, roots: [i.deck], passRate: 0.9, days: GOAL_DAYS, limits: new Map([[i.deck, { newPerDay }]]) });
  return f.days.map((d) => d.scheduled + d.expected);
}

describe('tune', () => {
  it('finds the most new cards a day that keep every day at or under the goal', () => {
    const notes = notesIn('Polski', 400);
    const input = inputFor('Polski', 40, notes, newCardsOf(notes), new Map([['Polski', { newPerDay: 10, reviewsPerDay: 9999 }]]));
    const r = tune(input);
    expect(r.over).toBe(false);
    expect(r.value).toBeGreaterThan(0);
    expect(r.loads).toHaveLength(GOAL_DAYS);
    expect(peak(r.loads)).toBeLessThanOrEqual(40);
    expect(r.loads).toEqual(loadsAtNewLimit(input, r.value));
    // One more a day goes over on some day: the value is the most that fits, not just one that does.
    expect(peak(loadsAtNewLimit(input, r.value + 1))).toBeGreaterThan(40);
    expect(r.newToday).toBe(r.value);
  });

  it('turns new cards off when the reviews already scheduled go over the goal, and never limits reviews', () => {
    const notes = notesIn('Polski', 60);
    const fresh = notesIn('Polski', 50);
    const input = inputFor('Polski', 20, [...notes, ...fresh], [...reviewsDueToday(notes), ...newCardsOf(fresh)], new Map([['Polski', { newPerDay: 10, reviewsPerDay: 9999 }]]));
    const r = tune(input);
    expect(r).toMatchObject({ value: 0, newToday: 0, over: true });
    expect(r.loads[0]).toBe(60);
  });

  it('counts only the deck’s own cards', () => {
    const polski = notesIn('Polski', 200);
    const thai = notesIn('Thai', 80);
    const settings = new Map([['Polski', { newPerDay: 10, reviewsPerDay: 9999 }], ['Thai', { newPerDay: 0, reviewsPerDay: 9999 }]]);
    const alone = tune(inputFor('Polski', 30, polski, newCardsOf(polski), settings));
    const beside = tune(inputFor('Polski', 30, [...polski, ...thai], [...newCardsOf(polski), ...reviewsDueToday(thai)], settings));
    expect(beside.value).toBe(alone.value);
    expect(beside.loads).toEqual(alone.loads);
  });

  it('offers no more new cards a day than the goal, or than the deck has', () => {
    const notes = notesIn('Polski', 3);
    const r = tune(inputFor('Polski', 500, notes, newCardsOf(notes), new Map([['Polski', { newPerDay: 10, reviewsPerDay: 9999 }]])));
    expect(r.value).toBe(3);
  });
});

describe("a review limit too low for the goal", () => {
  const due = notesIn('Polski', 120);
  const fresh = notesIn('Polski', 400);
  const notes = [...due, ...fresh];
  const cards = [...reviewsDueToday(due), ...newCardsOf(fresh)];
  const at = (goal: number, reviewsPerDay: number, over: Partial<GoalInput> = {}) =>
    tune({ ...inputFor('Polski', goal, notes, cards, new Map([['Polski', { newPerDay: 10, reviewsPerDay }]])), ...over });

  it('is said, with the limit the goal has time for, and gone once it is raised to that', () => {
    const held = at(200, 60);
    expect(held.reviewLimit).toEqual({ limit: 60, raiseTo: 200 });
    // The limit, not the goal, is what the month runs into.
    expect(peak(held.loads)).toBeLessThanOrEqual(60);
    const raised = at(200, held.reviewLimit!.raiseTo);
    expect(raised.reviewLimit).toBeUndefined();
    expect(peak(raised.loads)).toBeLessThanOrEqual(200);
    expect(held.newToday).toBe(0);
    expect(raised.newToday).toBeGreaterThan(0);
  });

  it('is shown only while the limit is still the one it was worked out at', () => {
    const settings: DeckSettings = { dailyGoal: 200, reviewsPerDay: 60, goalTuned: at(200, 60) };
    const hold = (s: DeckSettings) => limitHold('Polski', new Map([['Polski', s]]), new Map());
    expect(hold(settings)).toEqual({ review: { limit: 60, raiseTo: 200 } });
    expect(hold({ ...settings, reviewsPerDay: 120 })).toBeUndefined();
    expect(hold({ ...settings, goalTuned: at(200, 200) })).toBeUndefined();
  });

  it('works the limit out from the time a review takes for a goal in minutes, to a round number', () => {
    // 20 minutes at the default 8 seconds is 150 reviews.
    expect(at(20, 60, { unit: 'minutes' }).reviewLimit).toEqual({ limit: 60, raiseTo: 150 });
    expect(at(21, 60, { unit: 'minutes' }).reviewLimit).toEqual({ limit: 60, raiseTo: 150 });
  });

  it('is not said when the goal is no higher than the limit, or its new cards all fit under it', () => {
    expect(at(60, 60).reviewLimit).toBeUndefined();
    expect(at(200, 9999).reviewLimit).toBeUndefined();
  });

  it('is not said when raising the limit would start no more new cards: they ignore it, there are none, or reviews take the whole goal', () => {
    expect(at(200, 60, { collection: { ...DEFAULT_COLLECTION_SETTINGS, dayStartsAtHour: H, newCardsIgnoreReviewLimit: true } }).reviewLimit).toBeUndefined();
    expect(at(200, 60, { notes: due, cards: reviewsDueToday(due) }).reviewLimit).toBeUndefined();
    expect(at(80, 100)).toMatchObject({ over: true });
    expect(at(80, 100).reviewLimit).toBeUndefined();
  });

  it('is not said during a vacation, which lowers the limits on purpose', () => {
    expect(at(200, 60, { vacation: { ...DEFAULT_VACATION, mode: 'light', newPerDeck: 5, from: '2026-11-10' } }).reviewLimit).toBeUndefined();
  });
});

describe('subdeck limits too low for the goal', () => {
  const tiers = ['Polski::Tier 1', 'Polski::Tier 2', 'Polski::Tier 3'];
  const notes = tiers.flatMap((d) => notesIn(d, 150));
  const cards = newCardsOf(notes);
  type Limits = Record<string, DeckSettings>;
  const each = (newPerDay: number): Limits => Object.fromEntries(tiers.map((d) => [d, { newPerDay }]));
  const settingsOf = (limits: Limits) => new Map<string, DeckSettings>([['Polski', { newPerDay: 10, reviewsPerDay: 9999 }], ...Object.entries(limits)]);
  const at = (limits: Limits, over: Partial<GoalInput> = {}) => tune({ ...inputFor('Polski', 60, notes, cards, settingsOf(limits)), ...over });

  it('are said, each with its limit, and gone once they are raised', () => {
    const held = at(each(1));
    expect(held.subdeckLimits).toEqual({ decks: tiers.map((deck) => ({ deck, limit: 1 })), raiseTo: 60 });
    expect(held.newToday).toBe(3);
    const raised = at(each(60));
    expect(raised.subdeckLimits).toBeUndefined();
    expect(raised.newToday).toBeGreaterThan(3);
    expect(peak(raised.loads)).toBeLessThanOrEqual(60);
  });

  it('are raised to what a minutes goal could pay for in new cards, to a round number', () => {
    // 3 minutes at the default 25 seconds a new card is 7 of them.
    expect(at(each(1), { goal: 3, unit: 'minutes', fit: 'average' }).subdeckLimits?.raiseTo).toBe(10);
  });

  it('are not said when the goal is what binds, or the tiers together let in as many as it sets', () => {
    expect(at(each(1), { goal: 5 }).subdeckLimits).toBeUndefined();
    expect(at(each(30)).subdeckLimits).toBeUndefined();
  });

  it('names a deck above the tiers whose limit is the low one, and leaves out one with little waiting', () => {
    const inGroup = notesIn('Polski::Words::Tier 1', 150);
    const few = notesIn('Polski::Verbs', 2);
    const all = [...inGroup, ...few];
    const settings = settingsOf({ 'Polski::Words': { newPerDay: 2 }, 'Polski::Words::Tier 1': { newPerDay: 60 }, 'Polski::Verbs': { newPerDay: 2 } });
    const r = tune(inputFor('Polski', 60, all, newCardsOf(all), settings));
    expect(r.subdeckLimits?.decks).toEqual([{ deck: 'Polski::Words', limit: 2 }]);
  });

  it('leaves out a tier turned off, and one with a goal of its own', () => {
    const r = at({ ...each(1), 'Polski::Tier 2': { newPerDay: 0 }, 'Polski::Tier 3': { newPerDay: 1, dailyGoal: 5 } });
    expect(r.subdeckLimits?.decks).toEqual([{ deck: 'Polski::Tier 1', limit: 1 }]);
    expect(at(each(0)).subdeckLimits).toBeUndefined();
  });

  it('are not said during a vacation, which lowers the limits on purpose', () => {
    expect(at(each(1), { vacation: { ...DEFAULT_VACATION, mode: 'light', newPerDeck: 5, from: '2026-11-10' } }).subdeckLimits).toBeUndefined();
  });

  it('are shown only while each limit is still the one it was worked out at', () => {
    const goalTuned = at(each(1));
    const hold = (limits: Limits) => limitHold('Polski', new Map([['Polski', { dailyGoal: 60, goalTuned }], ...Object.entries(limits)]), new Map());
    expect(hold(each(1))).toEqual({ subdecks: goalTuned.subdeckLimits });
    expect(hold({ ...each(1), 'Polski::Tier 2': { newPerDay: 20 } })).toBeUndefined();
  });
});

describe('parseDailyGoal', () => {
  it('takes a whole number in range and refuses anything else with the reason', () => {
    expect(parseDailyGoal(' 120 ', 'cards')).toEqual({ goal: 120 });
    for (const bad of ['', '0', '-5', '12.5', 'abc', String(MAX_DAILY_GOAL + 1)]) {
      expect(parseDailyGoal(bad, 'cards')).toEqual({ error: `Enter a whole number from 1 to ${MAX_DAILY_GOAL}.` });
    }
  });

  it('holds minutes to a day’s worth, and says so in minutes', () => {
    expect(parseDailyGoal('20', 'minutes')).toEqual({ goal: 20 });
    expect(parseDailyGoal(String(MAX_DAILY_MINUTES), 'minutes')).toEqual({ goal: MAX_DAILY_MINUTES });
    for (const bad of ['', '0', '1.5', String(MAX_DAILY_MINUTES + 1)]) {
      expect(parseDailyGoal(bad, 'minutes')).toEqual({ error: `Enter a whole number of minutes from 1 to ${MAX_DAILY_MINUTES}.` });
    }
  });
});

describe('tunedToday and withTuning', () => {
  const result = (over: Partial<GoalResult> = {}): GoalResult =>
    ({ day: '2026-11-11', goal: 50, value: 6, newToday: 6, loads: [40], over: false, ...over });

  it('is current only on the study day it was worked out, for the goal the deck has now', () => {
    const s: DeckSettings = { dailyGoal: 50, goalTuned: result() };
    expect(tunedToday(s, NOW, H)).toBe(true);
    expect(tunedToday({ ...s, dailyGoal: 60 }, NOW, H)).toBe(false);
    expect(tunedToday(s, new Date(2026, 10, 12, 12), H)).toBe(false);
    // 2 AM on the 12th is still the 11th's study day.
    expect(tunedToday(s, new Date(2026, 10, 12, 2), H)).toBe(true);
    expect(tunedToday({ dailyGoal: 50 }, NOW, H)).toBe(false);
  });

  it('sets a preset-less deck’s own new limit, and leaves an Anki deck’s limit to the collection', () => {
    expect(withTuning({ newPerDay: 10 }, result(), 'own', 10)).toMatchObject({ newPerDay: 6 });
    expect(withTuning({ newPerDay: 10 }, result(), 'anki', null)).toEqual({ newPerDay: 10, goalTuned: result(), goalReplaced: null });
  });

  it('keeps the value the first tuning replaced and puts it back when the goal is turned off', () => {
    const first = withTuning({ newPerDay: 10, dailyGoal: 50 }, result({ value: 45 }), 'own', 10);
    const second = withTuning(first, result({ value: 0, over: true }), 'own', 45);
    expect(second.goalReplaced).toBe(10);
    expect(goalTurnedOff(second, 'own')).toEqual({ settings: { newPerDay: 10, dailyGoal: undefined, goalTuned: undefined } });
    // A preset-less deck that had no limit of its own goes back to none; an Anki deck's is put back in the collection.
    const own = withTuning({ dailyGoal: 50 }, result({ value: 0 }), 'own', null);
    expect(goalTurnedOff(own, 'own').settings.newPerDay).toBeUndefined();
    expect(goalTurnedOff(withTuning({ dailyGoal: 50 }, result(), 'anki', 8), 'anki').ankiLimit).toBe(8);
    expect(goalTurnedOff(withTuning({ dailyGoal: 50 }, result(), 'anki', null), 'anki').ankiLimit).toBeNull();
    // Never tuned: nothing is put back.
    expect(goalTurnedOff({ dailyGoal: 50, newPerDay: 4 }, 'own')).toEqual({ settings: { newPerDay: 4, dailyGoal: undefined, goalTuned: undefined } });
  });
});

describe('withoutGateUnderGoal', () => {
  it('drops the gate’s cap, and what was worked out for it, where a goal is set', () => {
    const both: DeckSettings = { gateCap: 10, dailyGoal: 50, goalReplaced: 4, goalTuned: { day: '2026-11-11', goal: 50, value: 12, newToday: 6, loads: [40], over: false }, newPerDay: 7 };
    expect(withoutGateUnderGoal(both)).toEqual({ gateCap: undefined, dailyGoal: 50, goalTuned: undefined, newPerDay: 7 });
  });

  it('gives the same settings back when there is a gate or a goal but not both', () => {
    const gate: DeckSettings = { gateCap: 10 };
    const goal: DeckSettings = { dailyGoal: 50, goalReplaced: 4 };
    expect(withoutGateUnderGoal(gate)).toBe(gate);
    expect(withoutGateUnderGoal(goal)).toBe(goal);
  });
});

describe('goalTarget', () => {
  const anki = { presetId: 1, newPerDay: 10, reviewsPerDay: 200 } as DeckParams;
  const params = new Map<string, DeckParams>([['Polski', anki], ['Filtered', { filtered: { reschedule: true, previewSecs: { again: 0, hard: 0, good: 0 } } } as DeckParams]]);

  it('names what the goal sets for each kind of deck, and nothing where it can set nothing', () => {
    expect(goalTarget('Polski', { gateCap: 10 }, params)).toBe('anki');
    expect(goalTarget('Polski', {}, params)).toBe('anki');
    expect(goalTarget('Mine', undefined, params)).toBe('own');
    expect(goalTarget('Polski::Made here', undefined, params)).toBeUndefined();
    expect(goalTarget('Filtered', { gateCap: 10 }, params)).toBeUndefined();
  });
});


/** A review answer on one of the deck's cards, in the last 30 days, that took `secs`. */
const reviewAnswer = (cardId: string, secs: number, day = 10): Answer =>
  ({ cardId, at: new Date(2026, 10, day, 12), rating: 3, kind: 'review', wasNew: false, takenMs: secs * 1000 });
/** A first answer on a new card that took `secs`. */
const learnAnswer = (cardId: string, secs: number): Answer =>
  ({ cardId, at: new Date(2026, 10, 10, 12), rating: 3, kind: 'learn', wasNew: true, takenMs: secs * 1000 });

/** Timed answers on the deck's cards: enough reviews and new cards for its own averages to be used. */
function timedAnswers(cards: Card[], reviewSecs: number, newSecs: number): Answer[] {
  return [
    ...cards.slice(0, MIN_TIMED_REVIEWS).map((c) => reviewAnswer(c.id, reviewSecs)),
    ...cards.slice(MIN_TIMED_REVIEWS, MIN_TIMED_REVIEWS + MIN_TIMED_NEW_CARDS).map((c) => learnAnswer(c.id, newSecs)),
  ];
}

describe('answerTimes', () => {
  const cards = newCardsOf(notesIn('Polski', 3));

  it('averages a review per answer and a new card across all its learning answers, in the last 30 days', () => {
    const t = answerTimes([
      reviewAnswer(cards[0].id, 2), reviewAnswer(cards[1].id, 4),
      learnAnswer(cards[0].id, 10), { ...learnAnswer(cards[0].id, 6), wasNew: false }, learnAnswer(cards[1].id, 20),
    ], NOW, H);
    expect(t).toEqual({ reviews: 2, reviewSecs: 3, newCards: 2, newSecs: 18 });
  });

  it('leaves out an answer with no time and one from before the window, so neither pulls an average toward nothing', () => {
    const t = answerTimes([reviewAnswer(cards[0].id, 6), reviewAnswer(cards[1].id, 0), reviewAnswer(cards[2].id, 600, 1), { ...reviewAnswer(cards[2].id, 600), at: new Date(2026, 9, 1) }], NOW, H);
    expect(t.reviews).toBe(2);
    expect(t.reviewSecs).toBe(303);
    expect(answerTimes([], NOW, H)).toEqual({ reviews: 0, newCards: 0 });
  });
});

describe('studyPace', () => {
  const mine = newCardsOf(notesIn('Polski::Czasowniki', MIN_TIMED_REVIEWS));
  const others = newCardsOf(notesIn('ไทย', 10));
  const notes = [...mine, ...others].map((c) => ({ ...omniNote(), id: c.noteId, deck: mine.includes(c) ? 'Polski::Czasowniki' : 'ไทย' }));
  const cards = [...mine, ...others];
  const answers = [...mine.map((c) => reviewAnswer(c.id, 5)), ...others.map((c) => reviewAnswer(c.id, 11))];

  it("is the deck's own time a review, its subdecks' answers included", () => {
    expect(studyPace({ notes, cards }, 'Polski', answers, NOW, H).review).toBe(5);
  });

  it("borrows the collection's in a deck with few timed reviews, then the default", () => {
    expect(studyPace({ notes, cards }, 'ไทย', answers, NOW, H).review).toBe(6);
    expect(studyPace({ notes, cards }, 'ไทย', [], NOW, H)).toEqual({ review: DEFAULT_REVIEW_SECONDS, new: DEFAULT_NEW_SECONDS });
  });
});

describe('studyPace, a new word', () => {
  const started = newCardsOf(notesIn('Polski', MIN_TIMED_NEW_CARDS + 1));
  const drill = started[MIN_TIMED_NEW_CARDS];
  const notes = started.map((c) => ({ ...omniNote(), id: c.noteId, deck: 'Polski', tags: c === drill ? ['skill'] : [] }));
  // Two learning answers each, and a drill far slower than any word.
  const answers = [...started.slice(0, -1).flatMap((c) => [learnAnswer(c.id, 8), learnAnswer(c.id, 4)]), learnAnswer(drill.id, 300)];

  it('is all its learning answers together, with a skill card left out', () => {
    expect(studyPace({ notes, cards: started }, 'Polski', answers, NOW, H)).toEqual({ review: DEFAULT_REVIEW_SECONDS, new: 12 });
  });
});

describe('goalSeconds', () => {
  const own = { reviews: MIN_TIMED_REVIEWS, reviewSecs: 2, newCards: MIN_TIMED_NEW_CARDS, newSecs: 14 };
  const all = { reviews: 900, reviewSecs: 4, newCards: 90, newSecs: 20 };

  it('uses the deck’s own averages once it has enough timed answers of each kind', () => {
    expect(goalSeconds(own, all)).toEqual({ review: 2, new: 14, borrowed: false, guessed: false, answers: MIN_TIMED_REVIEWS });
  });

  it('borrows the collection’s for the kind it lacks, and says it did', () => {
    expect(goalSeconds({ ...own, newCards: MIN_TIMED_NEW_CARDS - 1 }, all)).toMatchObject({ review: 2, new: 20, borrowed: true, guessed: false });
    expect(goalSeconds({ reviews: 31, reviewSecs: 9, newCards: 0 }, all)).toMatchObject({ review: 4, new: 20, borrowed: true, answers: 31 });
  });

  it('falls back to the defaults only where nothing in the collection has been timed, and calls that a guess', () => {
    expect(goalSeconds({ reviews: 0, newCards: 0 }, { reviews: 0, newCards: 0 })).toEqual({ review: DEFAULT_REVIEW_SECONDS, new: DEFAULT_NEW_SECONDS, borrowed: true, guessed: true, answers: 0 });
  });
});

describe('tune for a goal in minutes', () => {
  const notes = notesIn('Polski', 400);
  const cards = newCardsOf(notes);
  const settings = new Map([['Polski', { newPerDay: 10, reviewsPerDay: 9999 }]]);
  const minutesFor = (answers: Answer[], goal = 20): GoalInput => ({ ...inputFor('Polski', goal, notes, cards, settings), unit: 'minutes', answers });
  /** The forecast's days priced the way the goal prices them, at a new card limit. */
  function minutesAtNewLimit(i: GoalInput, newPerDay: number, review: number, fresh: number): number[] {
    const f = forecast({ ...i, roots: [i.deck], passRate: passRate(i.answers, NOW, H), days: GOAL_DAYS, limits: new Map([[i.deck, { newPerDay }]]) });
    return f.days.map((d) => (d.introduced * fresh + (d.scheduled + d.expected - d.introduced) * review) / 60);
  }

  it('finds the most new cards a day that keep every day at or under the minutes, priced by the deck’s own times', () => {
    const input = minutesFor(timedAnswers(cards, 2, 14));
    const r = tune(input);
    expect(r).toMatchObject({ unit: 'minutes', over: false, goal: 20, seconds: { review: 2, new: 14, borrowed: false } });
    expect(r.value).toBeGreaterThan(0);
    expect(peak(r.loads)).toBeLessThanOrEqual(20.05);
    expect(r.loads).toEqual(minutesAtNewLimit(input, r.value, 2, 14).map((v) => Math.round(v * 10) / 10));
    // One more a day goes over on some day: the value is the most that fits, not just one that does.
    expect(peak(minutesAtNewLimit(input, r.value + 1, 2, 14))).toBeGreaterThan(20);
  });

  it('also counts the cards behind each day of a minutes goal, and leaves them off a cards goal', () => {
    const input = minutesFor(timedAnswers(cards, 2, 14));
    const r = tune(input);
    const f = forecast({ ...input, roots: [input.deck], passRate: passRate(input.answers, NOW, H), days: GOAL_DAYS, limits: new Map([[input.deck, { newPerDay: r.value }]]) });
    expect(r.cardLoads).toEqual(f.days.map((d) => d.scheduled + d.expected));
    expect(tune({ ...input, unit: 'cards', goal: 40 }).cardLoads).toBeUndefined();
  });

  it('gives a deck whose answers take longer fewer new cards for the same minutes', () => {
    const quick = tune(minutesFor(timedAnswers(cards, 2, 14)));
    const slow = tune(minutesFor(timedAnswers(cards, 8, 40)));
    expect(slow.value).toBeLessThan(quick.value);
    expect(slow.seconds).toMatchObject({ review: 8, new: 40 });
  });

  it('prices a deck with too little timing at the collection’s average, and says that is what it did', () => {
    const others = notesIn('Thai', 200);
    const otherCards = newCardsOf(others);
    const input = { ...minutesFor(timedAnswers(otherCards, 4, 20)), notes: [...notes, ...others], cards: [...cards, ...otherCards] };
    expect(tune(input).seconds).toMatchObject({ review: 4, new: 20, borrowed: true, guessed: false, answers: 0 });
  });

  it('guesses, and says so, where nothing has been timed at all', () => {
    expect(tune(minutesFor([])).seconds).toMatchObject({ review: DEFAULT_REVIEW_SECONDS, new: DEFAULT_NEW_SECONDS, borrowed: true, guessed: true });
  });

  it('turns new cards off when the reviews already scheduled take more than the minutes', () => {
    const due = notesIn('Polski', 60);
    const fresh = notesIn('Polski', 50);
    const dueCards = reviewsDueToday(due);
    const input = {
      ...inputFor('Polski', 2, [...due, ...fresh], [...dueCards, ...newCardsOf(fresh)], settings), unit: 'minutes' as const,
      answers: timedAnswers(dueCards, 10, 30),
    };
    const r = tune(input);
    expect(r).toMatchObject({ value: 0, newToday: 0, over: true });
    expect(r.loads[0]).toBe(10);
  });
});

describe('a goal’s unit in the settings', () => {
  it('is cards unless the settings say minutes', () => {
    expect(goalUnitOf(undefined)).toBe('cards');
    expect(goalUnitOf({ dailyGoal: 50 })).toBe('cards');
    expect(goalUnitOf({ dailyGoal: 20, goalUnit: 'minutes' })).toBe('minutes');
  });

  it('retunes at once when the unit changes, even to the same number, and treats a tuning saved before minutes as cards', () => {
    const cardsResult: GoalResult = { day: '2026-11-11', goal: 20, value: 6, newToday: 6, loads: [15], over: false };
    expect(tunedToday({ dailyGoal: 20, goalTuned: cardsResult }, NOW, H)).toBe(true);
    expect(tunedToday({ dailyGoal: 20, goalUnit: 'minutes', goalTuned: cardsResult }, NOW, H)).toBe(false);
    expect(tunedToday({ dailyGoal: 20, goalUnit: 'minutes', goalTuned: { ...cardsResult, unit: 'minutes' } }, NOW, H)).toBe(true);
    expect(tunedToday({ dailyGoal: 20, goalTuned: { ...cardsResult, unit: 'minutes' } }, NOW, H)).toBe(false);
  });

  it('is cleared with the goal when it is turned off', () => {
    expect(goalTurnedOff({ dailyGoal: 20, goalUnit: 'minutes', newPerDay: 4 }, 'own')).toEqual({ settings: { newPerDay: 4, dailyGoal: undefined, goalUnit: undefined, goalFit: undefined, goalTuned: undefined } });
  });
});

describe('a goal held to the average', () => {
  const settings = new Map([['Polski', { newPerDay: 10, reviewsPerDay: 9999 }]]);
  const mean = (loads: number[]) => loads.reduce((n, v) => n + v, 0) / loads.length;

  it('is a ceiling unless the settings say average', () => {
    expect(goalFitOf(undefined)).toBe('ceiling');
    expect(goalFitOf({ dailyGoal: 40 })).toBe('ceiling');
    expect(goalFitOf({ dailyGoal: 40, goalFit: 'average' })).toBe('average');
  });

  it('finds the most new cards that keep the average at the goal, which is more than keeping every day under it', () => {
    const notes = notesIn('Polski', 400);
    const input = inputFor('Polski', 20, notes, newCardsOf(notes), settings);
    const every = tune(input);
    const avg = tune({ ...input, fit: 'average' });
    expect(avg.fit).toBe('average');
    expect(every.fit).toBeUndefined();
    expect(avg.value).toBeGreaterThan(every.value);
    expect(mean(avg.loads)).toBeLessThanOrEqual(20);
    // One more a day takes the average over, so the value is the most that fits.
    expect(mean(loadsAtNewLimit(input, avg.value + 1))).toBeGreaterThan(20);
    // The price of the room: the busiest day is over the goal.
    expect(peak(avg.loads)).toBeGreaterThan(20);
    expect(avg.loads).toEqual(loadsAtNewLimit(input, avg.value));
  });

  it('turns new cards off only when the average of the reviews alone is over the goal', () => {
    const notes = notesIn('Polski', 60);
    const fresh = notesIn('Polski', 50);
    const input = inputFor('Polski', 20, [...notes, ...fresh], [...reviewsDueToday(notes), ...newCardsOf(fresh)], settings);
    // Sixty reviews due today and a quiet month after: over on the first day, but not on average.
    expect(tune(input)).toMatchObject({ value: 0, over: true });
    const avg = tune({ ...input, fit: 'average' });
    expect(avg.over).toBe(false);
    expect(mean(avg.loads)).toBeLessThanOrEqual(20);
  });

  it('retunes at once when the fit changes', () => {
    const result: GoalResult = { day: '2026-11-11', goal: 20, value: 6, newToday: 6, loads: [15], over: false };
    expect(tunedToday({ dailyGoal: 20, goalTuned: result }, NOW, H)).toBe(true);
    expect(tunedToday({ dailyGoal: 20, goalFit: 'average', goalTuned: result }, NOW, H)).toBe(false);
    expect(tunedToday({ dailyGoal: 20, goalFit: 'average', goalTuned: { ...result, fit: 'average' } }, NOW, H)).toBe(true);
  });

  it('is cleared with the goal when it is turned off', () => {
    expect(goalTurnedOff({ dailyGoal: 20, goalFit: 'average', newPerDay: 4 }, 'own').settings.goalFit).toBeUndefined();
  });
});

describe('neverRaisedToday', () => {
  const r = (day: string, value: number): GoalResult => ({ day, goal: 3, value, newToday: value, loads: [], over: false });
  it('keeps the earlier value when a retune the same day would raise it', () => {
    expect(neverRaisedToday(r('2026-12-08', 5), r('2026-12-08', 6)).value).toBe(5);
  });
  it('lets a lower value through the same day', () => {
    expect(neverRaisedToday(r('2026-12-08', 5), r('2026-12-08', 3)).value).toBe(3);
  });
  it('lets a new study day start from its own value', () => {
    expect(neverRaisedToday(r('2026-12-07', 5), r('2026-12-08', 8)).value).toBe(8);
    expect(neverRaisedToday(undefined, r('2026-12-08', 8)).value).toBe(8);
  });
  it('holds a first tuning after answers today to the new cards already started', () => {
    expect(neverRaisedToday(undefined, r('2026-12-08', 8), { any: true, introduced: 5 }).value).toBe(5);
    expect(neverRaisedToday(r('2026-12-07', 4), r('2026-12-08', 8), { any: true, introduced: 0 }).value).toBe(0);
  });
  it('leaves a first tuning before any answers, and a lower value, alone', () => {
    expect(neverRaisedToday(undefined, r('2026-12-08', 8), { any: false, introduced: 0 }).value).toBe(8);
    expect(neverRaisedToday(undefined, r('2026-12-08', 3), { any: true, introduced: 5 }).value).toBe(3);
  });
});

describe('a budget deck whose language is being maintained', () => {
  const r = (day: string, value: number, over: Partial<GoalResult> = {}): GoalResult => ({ day, goal: 30, value, newToday: value, loads: [], over: false, ...over });
  const none = (day: string) => r(day, 0, { maintained: true });

  it('keeps the tuning for the screens and leaves its own limit alone', () => {
    expect(keptMaintaining({ budgetWeight: 2, newPerDay: 8, goalReplaced: 12, goalTuned: r('2026-12-07', 6) }, none('2026-12-08')))
      .toEqual({ budgetWeight: 2, newPerDay: 8, goalReplaced: 12, goalTuned: none('2026-12-08') });
  });

  it('gets the day back when it is learned again the same day, and no more than it had', () => {
    const before = keptMaintaining({ goalTuned: r('2026-12-08', 6) }, none('2026-12-08')).goalTuned;
    expect(neverRaisedToday(before, r('2026-12-08', 9)).value).toBe(6);
    // Maintained since the day began: nothing was set today, so what's worked out stands.
    const all = keptMaintaining({ goalTuned: r('2026-12-07', 6) }, none('2026-12-08')).goalTuned;
    expect(neverRaisedToday(all, r('2026-12-08', 9)).value).toBe(9);
    expect(neverRaisedToday(all, r('2026-12-08', 9), { any: true, introduced: 0 }).value).toBe(0);
  });
});

describe('answeredToday', () => {
  const at = (d: Date, cardId: string, wasNew: boolean, extra: object = {}) => ({ cardId, at: d, rating: 3 as const, kind: 'review' as const, wasNew, takenMs: 1000, ...extra });
  const now = new Date(2026, 11, 8, 15);
  const own = new Set(['a', 'b']);
  it('counts this study day\'s answers on the deck\'s own cards', () => {
    const answers = [at(new Date(2026, 11, 8, 9), 'a', true), at(new Date(2026, 11, 8, 9), 'b', false), at(new Date(2026, 11, 8, 9), 'x', true), at(new Date(2026, 11, 7, 12), 'b', true)];
    expect(answeredToday(answers, own, now, 4)).toEqual({ any: true, introduced: 1 });
  });
  it('treats 2 AM as the previous study day and ignores previews', () => {
    expect(answeredToday([at(new Date(2026, 11, 8, 2), 'a', true)], own, now, 4)).toEqual({ any: false, introduced: 0 });
    expect(answeredToday([at(new Date(2026, 11, 8, 9), 'a', true, { preview: true })], own, now, 4)).toEqual({ any: false, introduced: 0 });
  });
});

describe('a review’s seconds', () => {
  const [card] = newCardsOf(notesIn('Polski', 1));
  const at = (day: number, secs: number, kind: 'review' | 'relearn') => ({ ...reviewAnswer(card.id, secs), kind, at: new Date(2026, 10, day, 12) });

  it('adds the repeats after Again to the card’s review that day, and counts another day apart', () => {
    const t = answerTimes([at(9, 5, 'review'), at(9, 3, 'relearn'), at(10, 4, 'review')], NOW, H);
    expect(t).toMatchObject({ reviews: 2, reviewSecs: 6 });
  });
});

describe('deckSeconds', () => {
  const cards = newCardsOf(notesIn('Polski', MIN_TIMED_REVIEWS + MIN_TIMED_SKILL_REVIEWS));
  const words = cards.slice(0, MIN_TIMED_REVIEWS);
  const drills = cards.slice(MIN_TIMED_REVIEWS);
  const answers = [...words.map((c) => reviewAnswer(c.id, 5)), ...drills.map((c) => reviewAnswer(c.id, 20))];
  const own = new Set(cards.map((c) => c.id));

  it('times skill cards apart from words', () => {
    const s = deckSeconds(answers, own, new Set(drills.map((c) => c.id)), NOW, H);
    expect(s.review).toBe(5);
    expect(s.skill?.review).toBe(20);
  });

  it('has no skill times for a deck with no skill cards', () => {
    expect(deckSeconds(answers, own, new Set(), NOW, H).skill).toBeUndefined();
  });

  it("prices a drill as a word until enough drills were timed, so one long first drill isn't the price of them all", () => {
    const skill = new Set(drills.map((c) => c.id));
    const first = (n: number) => deckSeconds([...words.map((c) => reviewAnswer(c.id, 5)), ...drills.slice(0, n).map((c) => learnAnswer(c.id, 240))], own, skill, NOW, H).skill!.new;
    expect(first(1)).toBe(DEFAULT_NEW_SECONDS);
    expect(first(MIN_BORROWED - 1)).toBe(DEFAULT_NEW_SECONDS);
    expect(first(MIN_BORROWED)).toBe(240);
  });
});

describe('averagedDays', () => {
  const days = (...runs: [number, number][]) => runs.flatMap(([count, n]) => Array<number>(n).fill(count));

  it('stops where the new cards run out, a trickle left over included', () => {
    expect(averagedDays(days([50, 10], [10, 20]))).toBe(10);
  });

  it('is never under a week, and is every day where new cards keep coming or never do', () => {
    expect(averagedDays(days([50, 2], [0, 28]))).toBe(MIN_AVERAGED_DAYS);
    expect(averagedDays(days([50, 30]))).toBe(30);
    expect(averagedDays(days([0, 30]))).toBe(30);
  });

  it('keeps a deck about to run out of new cards at its goal until it does', () => {
    const notes = notesIn('Polski', 200);
    const input: GoalInput = { ...inputFor('Polski', 60, notes, newCardsOf(notes), new Map([['Polski', { newPerDay: 10, reviewsPerDay: 9999 }]])), fit: 'average' };
    const r = tune(input);
    expect(r.averagedDays).toBeLessThan(GOAL_DAYS);
    expect(meanLoad(r.loads, r.averagedDays)).toBeLessThanOrEqual(60);
  });
});
