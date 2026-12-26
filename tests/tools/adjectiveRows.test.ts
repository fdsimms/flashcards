import { describe, expect, it } from 'vitest';
import type { Language } from '../../src/reader/api';
import { adjectiveKeys, adjectiveLesson, adjectiveLine, adjectiveRows, kindsOf, lessonLines, withNoun, withoutNoun } from '../../src/tools/adjectiveRows';
import { adjectiveRungsOf } from '../../src/tools/adjectiveDrills';
import { adjectiveTense } from '../../src/tools/lessonKeys';
import { groupOf, tenseGroups } from '../../src/tools/verbGroups';
import { JAPANESE, NORWEGIAN } from '../support/adjectives';
import { verbOf } from '../support/verbs';

const kinds = (language: Language, rung: string, notes: Parameters<typeof verbOf>[0][]) => notes.map((n) => groupOf(language, adjectiveTense(rung), verbOf(n))?.id);

describe('the kinds of adjective', () => {
  it('are told by their own forms in Norwegian, with liten and bra in none', () => {
    const { dyr, grønn, billig, sulten, liten, bra } = NORWEGIAN;
    expect(kinds('nb', 'indefinite', [dyr, grønn, billig, sulten, liten, bra])).toEqual(['t', 't', '-', 'en', undefined, undefined]);
  });

  it('are the same on every Japanese card, きらい a な adjective and いい in none', () => {
    for (const { rung } of adjectiveRungsOf('ja')) expect(kinds('ja', rung, Object.values(JAPANESE)), rung).toEqual(['い', 'い', 'な', 'な', 'な', undefined, undefined]);
  });

  it('have lessons for every card that asks them', () => {
    for (const language of ['nb', 'ja'] as const) for (const { rung } of adjectiveRungsOf(language)) expect(tenseGroups(language, kindsOf(language, rung)).length, rung).toBeGreaterThan(1);
  });
});

describe("an adjective's lines", () => {
  it('are in the lesson that has a row for them', () => {
    expect(adjectiveLine('ja', 'conditional · なら')).toEqual({ tense: adjectiveTense('linking'), label: 'if' });
    expect(adjectiveLine('nb', 'indefinite · neuter')).toEqual({ tense: adjectiveTense('indefinite'), label: 'et hus' });
    expect([adjectiveLine('ja', 'polite · present'), adjectiveLine('nb', 'definite · singular'), adjectiveLine('pl', 'genitive · feminine')]).toEqual([undefined, undefined, undefined]);
    expect(adjectiveKeys('negative')).toEqual(['negative · plain', 'past · plain', 'negative · plain past']);
  });

  it("are practiced with the others of their kind of form where they've no row", () => {
    expect(adjectiveLesson('ja', { key: 'polite · present', group: 'polite' })).toBe(adjectiveTense('polite'));
    expect(adjectiveLesson('nb', { key: 'definite · singular', group: 'definite' })).toBeUndefined();
  });

  it('have an い adjective as it is before a noun', () => {
    const before = (id: keyof typeof JAPANESE) => lessonLines(adjectiveTense('linking'), verbOf(JAPANESE[id]).forms).find((f) => f.label === 'before a noun')?.answers;
    expect([before('新しい'), before('いい'), before('便利')]).toEqual([['新しい'], ['いい'], ['便利な']]);
  });
});

it('reads a form with the noun of its row typed too', () => {
  const tense = adjectiveTense('indefinite');
  expect(withNoun(tense, 'et hus', ['dyrt'])).toEqual(['et dyrt hus']);
  expect([withoutNoun(tense, 'et hus', 'et dyrt hus'), withoutNoun(tense, 'et hus', 'dyrt'), withoutNoun(tense, 'et hus', 'et hus')]).toEqual(['dyrt', 'dyrt', 'et hus']);
  expect(withNoun(adjectiveTense('negative'), 'past', ['高かった'])).toEqual([]);
  expect(adjectiveRows('present')).toEqual([]);
});
