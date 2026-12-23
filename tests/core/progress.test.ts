import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { fitsSentences, GURU_INTERVAL_DAYS, hasSettled, isInProgress, parseGateCap, SENTENCE_WORD_DAYS, settledInLog, settledOnce } from '../../src/core/progress';
import { review } from '../../src/core/scheduler';
import type { Card } from '../../src/core/types';
import { NOW, omniNote } from '../support/fixtures';

const withSched = (c: Card, over: Partial<Card['sched']>): Card => ({ ...c, sched: { ...c.sched, ...over } });

describe('isInProgress', () => {
  const [card] = makeCards(omniNote(), NOW);
  it("doesn't count a new card until it's met", () => {
    expect(isInProgress(card)).toBe(false);
  });
  it('counts learning and relearning cards, and reviews under a week out', () => {
    expect(isInProgress(withSched(card, { state: 1 }))).toBe(true);
    expect(isInProgress(withSched(card, { state: 3, scheduledDays: 30 }))).toBe(true);
    expect(isInProgress(withSched(card, { state: 2, scheduledDays: GURU_INTERVAL_DAYS - 1 }))).toBe(true);
  });
  it('lets a card go once its next review is a week or more away', () => {
    expect(isInProgress(withSched(card, { state: 2, scheduledDays: GURU_INTERVAL_DAYS }))).toBe(false);
  });
  it('counts a forgotten card again: Again on a long review sends it back to relearning', () => {
    const mature = withSched(card, { state: 2, scheduledDays: 40, stability: 40, difficulty: 5, reps: 6, lastReview: new Date(2026, 9, 1).toISOString(), due: NOW.toISOString() });
    expect(isInProgress(mature)).toBe(false);
    expect(isInProgress({ ...mature, sched: review(mature.sched, 1, NOW).sched })).toBe(true);
  });
});

describe('parseGateCap', () => {
  it('takes a whole number from 1 to 5000 and says why anything else is refused', () => {
    expect(parseGateCap(' 120 ')).toEqual({ cap: 120 });
    expect(parseGateCap('12.5')).toEqual({ error: 'Enter a whole number from 1 to 5000.' });
    expect(parseGateCap('0')).toHaveProperty('error');
    expect(parseGateCap('9000')).toHaveProperty('error');
  });
});

describe('hasSettled', () => {
  const [made] = makeCards(omniNote(), NOW);
  const at = (state: number, scheduledDays: number) => withSched(made, { state, scheduledDays });
  const once = new Set([made.id]);
  it('is a card a week or more out now, or one that has been before', () => {
    expect(hasSettled(at(2, GURU_INTERVAL_DAYS), new Set())).toBe(true);
    expect(hasSettled(at(2, 2), new Set())).toBe(false);
    expect(hasSettled(at(2, 2), once)).toBe(true);
    expect(hasSettled(at(3, 1), once)).toBe(true);
  });
  it('is not a card that is new again', () => {
    expect(hasSettled(at(0, 0), once)).toBe(false);
  });
});

describe('fitsSentences', () => {
  it('takes a word in Review four or more days out, and none still being learned or relearned', () => {
    const at = (state: number, scheduledDays: number) => fitsSentences({ sched: { state, scheduledDays } } as never);
    expect([at(2, 3), at(2, SENTENCE_WORD_DAYS), at(2, 30)]).toEqual([false, true, true]);
    expect([at(0, 0), at(1, 10), at(3, 10)]).toEqual([false, false, false]);
    expect(SENTENCE_WORD_DAYS).toBeLessThan(GURU_INTERVAL_DAYS);
  });
});

describe('settledOnce', () => {
  it("reads Anki's log for a card in the kept collection, and Franki's own for the rest", () => {
    const cards = [{ id: 'a', ankiId: '1' }, { id: 'b', ankiId: '2' }, { id: 'c' }];
    // b was forgotten on another device: Anki's log knows, Franki's doesn't.
    expect([...settledOnce(cards, new Set(['b', 'c']), new Set(['1']))]).toEqual(['a', 'c']);
    expect([...settledOnce(cards, new Set(['b', 'c']), undefined)]).toEqual(['b', 'c']);
  });
});

describe('settledInLog', () => {
  const entry = (cardId: string, day: number, days: number, state = 2) => ({
    cardId, state, reviewedAt: new Date(2026, 9, day, 18).toISOString(), due: new Date(2026, 9, day + days, 18).toISOString(),
  });
  it('finds a card once an answer has put it a week out, across a change of clocks too', () => {
    // The clocks change on October 25 in much of Europe and November 1 in North America.
    expect([...settledInLog([entry('a', 1, 7), entry('a', 8, 1), entry('b', 1, 6), entry('c', 20, 7), entry('d', 28, 7)])].sort()).toEqual(['a', 'c', 'd']);
  });
  it('starts over at an answer to the card as a new one', () => {
    expect([...settledInLog([entry('a', 1, 9), entry('a', 10, 0, 0)])]).toEqual([]);
    expect([...settledInLog([entry('a', 1, 9), entry('a', 10, 0, 0), entry('a', 12, 8)])]).toEqual(['a']);
    // Easy on a new card can settle it at once.
    expect([...settledInLog([entry('a', 1, 8, 0)])]).toEqual(['a']);
  });
});
