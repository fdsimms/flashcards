import { describe, expect, it } from 'vitest';
import { askedSummary, asksFirst, parseAnswerFirstOff } from '../../src/core/answerFirst';

describe('answer before you see it, by language', () => {
  it('leaves out only the languages turned off', () => {
    expect(asksFirst(true, ['th'], 'Languages::ภาษาไทย')).toBe(false);
    expect(asksFirst(true, ['th'], 'Languages::Polski')).toBe(true);
    expect(asksFirst(true, ['th'], 'Trivia')).toBe(true);
    expect(asksFirst(false, [], 'Languages::Polski')).toBe(false);
  });

  it('reads the kept list, dropping anything that is not a language', () => {
    expect(parseAnswerFirstOff('["th","pl","nope"]')).toEqual(expect.arrayContaining(['th', 'pl']));
    expect(parseAnswerFirstOff('["th","pl","nope"]')).toHaveLength(2);
    expect(parseAnswerFirstOff(undefined)).toEqual([]);
    expect(parseAnswerFirstOff('not json')).toEqual([]);
  });

  it('says which languages are asked', () => {
    expect(askedSummary(['pl', 'th', 'ru'], [])).toBe('All');
    expect(askedSummary(['pl', 'th', 'ru'], ['th'])).toBe('All but Thai');
    expect(askedSummary(['pl', 'th', 'ru'], ['th', 'ru'])).toBe('1 of 3');
    expect(askedSummary(['th'], ['th'])).toBe('None');
    expect(askedSummary([], ['th'])).toBeUndefined();
  });
});
