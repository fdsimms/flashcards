import { describe, expect, it } from 'vitest';
import { catchUpQuotas, DEFAULT_CATCH_UP, overdueReviews, parseCatchUp, resolveCatchUp, type CatchUpPrefs } from '../../src/core/catchUp';
import { queueInput, treeQueue } from '../../src/core/deckTree';
import { DEFAULT_COLLECTION_SETTINGS } from '../../src/core/config';
import type { Card, Note } from '../../src/core/types';

const H = 4;
const NOW = new Date(2026, 10, 11, 12);
const ago = (days: number) => new Date(2026, 10, 11 - days, 12).toISOString();

function card(id: string, deck: string, state: 0 | 2, due: string): { card: Card; note: Note } {
  return {
    note: { id: `n-${id}`, deck, model: 'Basic', fields: { Front: id, Back: id }, tags: [] },
    card: {
      id, noteId: `n-${id}`, kind: 'forward', suspended: false, retired: false,
      sched: { due, state, stability: 10, difficulty: 5, reps: state ? 3 : 0, lapses: 0, elapsedDays: 10, scheduledDays: 10, learningSteps: 0, lastReview: state ? ago(20) : null },
    },
  };
}

/** 30 overdue reviews in one deck, 10 in another, and 5 new cards in the first. */
const DATA = [
  ...Array.from({ length: 30 }, (_, i) => card(`a${i}`, 'Lang::A', 2, ago(3))),
  ...Array.from({ length: 10 }, (_, i) => card(`b${i}`, 'Lang::B', 2, ago(3))),
  ...Array.from({ length: 5 }, (_, i) => card(`new${i}`, 'Lang::A', 0, ago(0))),
];
const CARDS = DATA.map((d) => d.card);
const NOTES = DATA.map((d) => d.note);

// 20 minutes at 60 seconds a review: 20 reviews a day.
const LIMIT = { minutes: 20, seconds: 60, lifted: false };

const input = (catchUpLimit: typeof LIMIT | undefined, studied = new Map()) => queueInput({
  notes: NOTES, cards: CARDS, params: new Map(), studied, startedToday: new Set(), cramNew: undefined, maintained: () => false,
  ownLimitsFor: () => undefined, drills: { perDay: () => Infinity, rank: () => 0 }, collection: { ...DEFAULT_COLLECTION_SETTINGS, dayStartsAtHour: H },
  now: NOW, catchUpLimit,
});

describe('what catching up offers', () => {
  it('changes nothing while not catching up', () => {
    const q = treeQueue('Lang', input(undefined));
    expect([q.due.length, q.fresh.length]).toEqual([40, 5]);
  });

  it('pauses new cards and shares the day\'s reviews between the decks', () => {
    const built = input(LIMIT);
    const all = treeQueue('Lang', built);
    expect([all.due.length, all.fresh.length]).toEqual([20, 0]);
    expect(treeQueue('Lang::A', built).due.length).toBe(15);
    expect(treeQueue('Lang::B', built).due.length).toBe(5);
    expect(built.catchUpWaiting).toBe(20);
  });

  it('offers no more once the day\'s reviews are done', () => {
    const built = input(LIMIT, new Map([['Lang::A', { introduced: 0, reviewed: 60 }]]));
    // 100 reviews today in all, 20 of them in the minutes: A has done far past its share.
    expect(treeQueue('Lang::A', built).due.length).toBe(0);
  });

  it('offers every review once lifted, with new cards still paused', () => {
    const q = treeQueue('Lang', input({ ...LIMIT, lifted: true }));
    expect([q.due.length, q.fresh.length]).toEqual([40, 0]);
  });

  it('leaves skill cards and buried cards out of the shares', () => {
    const quotas = catchUpQuotas({
      limit: LIMIT, cardsByDeck: new Map([['A', CARDS.slice(0, 30)]]), studied: new Map(), skill: new Set(CARDS.slice(0, 15).map((c) => c.id)),
      held: undefined, now: NOW, dayStartsAtHour: H,
    });
    expect(quotas.waiting).toBe(0);
    expect(quotas.quotaFor('A')).toBe(15);
  });
});

describe('when it applies', () => {
  const on: CatchUpPrefs = { on: true, minutes: 30 };
  const resolve = (prefs: CatchUpPrefs, overdue: number, now = NOW, onVacation = false) =>
    resolveCatchUp(prefs, { overdue, seconds: 10, now, dayStartsAtHour: H, onVacation });

  it('starts only once the overdue reviews take longer than the minutes', () => {
    expect(resolve(on, 180).limit).toBeUndefined();
    expect(resolve(on, 181)).toEqual({ prefs: { ...on, activeDay: '2026-11-11' }, limit: { minutes: 30, seconds: 10, lifted: false } });
  });

  it('stays while any are overdue, through the day they run out', () => {
    const started = { ...on, activeDay: '2026-11-11' };
    expect(resolve(started, 0).limit).toBeDefined();
    expect(resolve(started, 5, new Date(2026, 10, 14, 12)).limit).toBeDefined();
    const after = resolve(started, 0, new Date(2026, 10, 12, 12));
    expect(after).toEqual({ prefs: on, limit: undefined });
  });

  it('counts the study day, not the calendar day', () => {
    expect(resolve({ ...on, activeDay: '2026-11-11' }, 0, new Date(2026, 10, 12, 1)).limit).toBeDefined();
  });

  it('ends when turned off, and waits out a vacation', () => {
    const started = { ...on, activeDay: '2026-11-11' };
    expect(resolve({ ...started, on: false }, 500)).toEqual({ prefs: { on: false, minutes: 30 }, limit: undefined });
    expect(resolve(started, 500, NOW, true)).toEqual({ prefs: started, limit: undefined });
  });

  it('is lifted only on the day that was asked', () => {
    const lifted = { ...on, activeDay: '2026-11-11', liftedDay: '2026-11-11' };
    expect(resolve(lifted, 500).limit?.lifted).toBe(true);
    expect(resolve(lifted, 500, new Date(2026, 10, 12, 12)).limit?.lifted).toBe(false);
  });

  it('counts as overdue only reviews due before today', () => {
    expect(overdueReviews(CARDS, new Set(), NOW, H)).toBe(40);
    expect(overdueReviews([card('t', 'A', 2, ago(0)).card], new Set(), NOW, H)).toBe(0);
  });

  it('reads a saved setting, and is off without one', () => {
    expect(parseCatchUp(null)).toEqual(DEFAULT_CATCH_UP);
    expect(parseCatchUp('not json')).toEqual(DEFAULT_CATCH_UP);
    expect(parseCatchUp(JSON.stringify({ on: true, minutes: 45, activeDay: '2026-11-11' }))).toEqual({ on: true, minutes: 45, activeDay: '2026-11-11' });
    expect(parseCatchUp(JSON.stringify({ on: true, minutes: 7 })).minutes).toBe(60);
  });
});
