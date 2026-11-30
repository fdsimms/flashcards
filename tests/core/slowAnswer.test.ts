import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { slowAnswerLine, slowAnswerRule, slowRating, wasSlow } from '../../src/core/slowAnswer';
import type { DeckSettings } from '../../src/core/types';

const all = (entries: [string, DeckSettings][]) => new Map(entries);

describe('slowAnswerRule', () => {
  it('is none until a deck sets a limit, and 0 turns it off', () => {
    expect(slowAnswerRule('Trivia', all([]))).toBeUndefined();
    expect(slowAnswerRule('Trivia', all([['Trivia', { slowAnswerSecs: 0 }]]))).toBeUndefined();
  });
  it('suggests Again unless the deck says Hard', () => {
    expect(slowAnswerRule('Trivia', all([['Trivia', { slowAnswerSecs: 3 }]]))).toEqual({ secs: 3, rating: 1 });
    expect(slowAnswerRule('Trivia', all([['Trivia', { slowAnswerSecs: 3, slowAnswerRating: 2 }]]))).toEqual({ secs: 3, rating: 2 });
  });
  it('is inherited by subdecks, which can set their own or turn it off', () => {
    const parent: [string, DeckSettings] = ['Trivia', { slowAnswerSecs: 5 }];
    expect(slowAnswerRule('Trivia::Music', all([parent]))?.secs).toBe(5);
    expect(slowAnswerRule('Trivia::Music', all([parent, ['Trivia::Music', { slowAnswerSecs: 2 }]]))?.secs).toBe(2);
    expect(slowAnswerRule('Trivia::Music', all([parent, ['Trivia::Music', { slowAnswerSecs: 0 }]]))).toBeUndefined();
  });
});

describe('wasSlow', () => {
  const rule = { secs: 2, rating: 1 as const };
  it('is slow only past the limit', () => {
    expect(wasSlow(rule, 2000)).toBe(false);
    expect(wasSlow(rule, 2001)).toBe(true);
  });
  it('is never slow with no rule or no measure', () => {
    expect(wasSlow(undefined, 60_000)).toBe(false);
    expect(wasSlow(rule, undefined)).toBe(false);
  });
});

describe('slowRating', () => {
  it('falls back to Again when Hard is not a button', () => {
    expect(slowRating({ secs: 2, rating: 2 }, [1, 2, 3, 4])).toBe(2);
    expect(slowRating({ secs: 2, rating: 2 }, [1, 3, 4])).toBe(1);
    expect(slowRating({ secs: 2, rating: 1 }, [1, 3, 4])).toBe(1);
  });
});

describe('slowAnswerLine', () => {
  it('says how long it took and what the limit is', () => {
    expect(slowAnswerLine({ secs: 3, rating: 1 }, 4200)).toBe('Took 4 seconds. Your limit for this deck is 3.');
    expect(slowAnswerLine({ secs: 1 as number, rating: 1 }, 1000)).toBe('Took 1 second. Your limit for this deck is 1.');
  });
});

describe('a slow answer is only a suggestion', () => {
  it('slowAnswer.ts reaches no scheduler or repo, so it cannot rate a card', () => {
    const src = readFileSync('src/core/slowAnswer.ts', 'utf8');
    expect(src).not.toMatch(/from '\.\/scheduler'|from '\.\.\/db|rateCard|saveCard/);
  });
});
