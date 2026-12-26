import { describe, expect, it } from 'vitest';
import { cardAnswerParams } from '../../src/core/cardParams';
import { DRILL_MAX_INTERVAL_DAYS, FORMS_MAX_INTERVAL_DAYS } from '../../src/core/skillTag';
import type { Card, DeckParams } from '../../src/core/types';

const params: DeckParams = { weights: [], desiredRetention: 0.9, maxInterval: 36500 };
const byDeck = new Map([['Polski', params], ['Thai', { ...params, maxInterval: 100 }]]);
const card = (over: Partial<Card> = {}) => ({ id: 'c', noteId: 'n', kind: 'forward', ...over }) as Card;
const note = (...tags: string[]) => ({ deck: 'Polski', tags });

describe('cardAnswerParams', () => {
  it("answers a word with its deck's settings", () => {
    expect(cardAnswerParams(card(), note(), byDeck)).toBe(params);
  });
  it('holds a drill to a week, a grammar point that changes the word to a month, and one that is a single thing to know to nothing', () => {
    expect(cardAnswerParams(card(), note('skill', 'skill::lang::pl', 'skill::drill::dates-day'), byDeck)!.maxInterval).toBe(DRILL_MAX_INTERVAL_DAYS);
    expect(cardAnswerParams(card(), note('skill', 'skill::lang::ja', 'skill::drill::grammar-ja.tai'), byDeck)!.maxInterval).toBe(FORMS_MAX_INTERVAL_DAYS);
    expect(cardAnswerParams(card(), note('skill', 'skill::lang::th', 'skill::drill::grammar-th.future'), byDeck)!.maxInterval).toBe(36500);
  });
});
