import { describe, expect, it } from 'vitest';
import type { Note } from '../../../src/core/types';
import { adjectiveStem, articleMissing, articleQuestions, germanNounOf, phrase, takesLine, type GermanNoun } from '../../../src/tools/german/declension';
import { checkTense, tenseGiven } from '../../../src/tools/tenseCards';

const forms = (lines: Record<string, [string, string]>) =>
  Object.entries(lines).map(([k, [sg, pl]]) => `${k} · singular: ${sg}<br>${k} · plural: ${pl}`).join('<br>');
const note = (id: string, entry: string, gender: string, lines: Record<string, [string, string]>): Note =>
  ({ id, deck: 'Deutsch', model: 'Omnilanguage', fields: { Entry: entry, Gender: gender, Meaning: id, PartOfSpeech: 'noun', Forms: forms(lines) }, tags: [] });

const mann = germanNounOf(note('man', 'Mann', 'm', { nominative: ['Mann', 'Männer'], accusative: ['Mann', 'Männer'], dative: ['Mann', 'Männern'], genitive: ['Mannes', 'Männer'] }))!;
const frau = germanNounOf(note('woman', 'die Frau', 'f', { nominative: ['Frau', 'Frauen'], accusative: ['Frau', 'Frauen'], dative: ['Frau', 'Frauen'], genitive: ['Frau', 'Frauen'] }))!;
const kind = germanNounOf(note('child', 'Kind', 'n', { nominative: ['Kind', 'Kinder'], accusative: ['Kind', 'Kinder'], dative: ['Kind', 'Kindern'], genitive: ['Kindes', 'Kinder'] }))!;
const wein = germanNounOf(note('wine', 'Wein', 'm', { nominative: ['Wein', 'Weine'], accusative: ['Wein', 'Weine'], dative: ['Wein', 'Weinen'], genitive: ['Weins', 'Weine'] }))!;

describe('a German noun', () => {
  it('is read with its gender and its cases, the article left off', () => {
    expect([frau.entry, frau.gender, frau.forms.dative]).toEqual(['Frau', 'f', { singular: 'Frau', plural: 'Frauen' }]);
    expect(germanNounOf(note('x', 'Leute', 'pl', { nominative: ['', 'Leute'] }))).toBeUndefined();
  });
});

describe('adjective stems', () => {
  it('follow the rules, and the exceptions hoch, dunkel, teuer and an adjective ending in -e', () => {
    expect(['alt', 'hoch', 'dunkel', 'teuer', 'sauer', 'müde', 'lila', 'super', 'ziemlich gut'].map(adjectiveStem))
      .toEqual(['alt', 'hoh', 'dunkl', 'teur', 'saur', 'müd', undefined, undefined, undefined]);
  });
});

describe('the phrase in a case', () => {
  it('takes the definite article', () => {
    expect(phrase('definite', mann, 'singular', 'dative')).toBe('dem Mann');
    expect(phrase('definite', mann, 'singular', 'genitive')).toBe('des Mannes');
    expect(phrase('definite', kind, 'plural', 'dative')).toBe('den Kindern');
  });
  it('takes ein, kein and mein, with no plural of ein', () => {
    expect(phrase('indefinite', mann, 'singular', 'accusative')).toBe('einen Mann');
    expect(phrase('indefinite', frau, 'singular', 'genitive', undefined, 'mein')).toBe('meiner Frau');
    expect(phrase('indefinite', kind, 'plural', 'dative', undefined, 'kein')).toBe('keinen Kindern');
    expect(phrase('indefinite', kind, 'plural', 'dative', undefined, 'ein')).toBeUndefined();
  });
  it('gives an adjective its ending after der, after ein and with no article', () => {
    expect(phrase('weak', mann, 'singular', 'nominative', 'alt')).toBe('der alte Mann');
    expect(phrase('weak', mann, 'singular', 'dative', 'alt')).toBe('dem alten Mann');
    expect(phrase('mixed', kind, 'singular', 'nominative', 'klein')).toBe('ein kleines Kind');
    expect(phrase('mixed', mann, 'singular', 'accusative', 'hoh')).toBe('einen hohen Mann');
    expect(phrase('strong', wein, 'singular', 'dative', 'rot')).toBe('rotem Wein');
    expect(phrase('strong', wein, 'singular', 'genitive', 'rot')).toBe('roten Weins');
    expect(phrase('strong', frau, 'plural', 'genitive', 'müd')).toBe('müder Frauen');
    expect(phrase('strong', kind, 'plural', 'dative', 'teur')).toBe('teuren Kindern');
  });
});

describe('a round', () => {
  it('shows the phrase after a preposition and asks it in the preposition\'s case, saying which case a wrong one was', () => {
    const qs = articleQuestions('weak', [mann, frau, kind], ['alt'], () => 0.1);
    expect(qs).toHaveLength(4);
    for (const q of qs) {
      expect(q.prompt).toMatch(/^\S+ \+ (der|die|das) alten? (Mann|Frau|Kind|Männer|Frauen|Kinder)$/);
      expect(q.takes).toBe(takesLine(q.prompt!.split(' ')[0], q.tense as 'dative', q.meaning));
    }
    const dative = [0.05, 0.25, 0.45, 0.65, 0.85].flatMap((r) => articleQuestions('weak', [mann], ['alt'], () => r)).find((q) => q.tense === 'dative' && q.person === 'singular')!;
    expect(dative.answers).toEqual(['dem alten Mann']);
    expect(checkTense('Dem alten Mann', dative)).toBe('right');
    expect(checkTense('den alten Mann', dative)).toBe('wrong');
    expect(tenseGiven('den alten Mann', dative)).toBe('accusative');
  });
  it('asks an adjective rung only with adjectives', () => {
    expect(articleQuestions('weak', [mann, frau, kind], [])).toEqual([]);
    expect(articleQuestions('definite', [mann, frau, kind], []).length).toBe(4);
  });
});

describe('which case a preposition takes', () => {
  it('says the meaning of a two-way preposition, since in takes either case', () => {
    expect(takesLine('wegen', 'genitive', 'because of')).toBe('wegen takes the genitive.');
    expect(takesLine('in', 'accusative', 'into')).toBe('in, meaning into, takes the accusative.');
    expect(takesLine('in', 'dative', 'in')).toBe('in, meaning in, takes the dative.');
  });
});

describe('what a card waits for', () => {
  const three: GermanNoun[] = [mann, frau, kind];
  it('three nouns with their cases, and on an adjective rung two adjectives', () => {
    expect(articleMissing('definite', [mann], [], false)).toBe('2 more nouns with their cases filled in');
    expect(articleMissing('definite', three, [], false)).toBeUndefined();
    expect(articleMissing('weak', three, ['alt'], false)).toBe('1 more adjective tagged as a quality');
    expect(articleMissing('weak', three, ['alt', 'neu'], false)).toBeUndefined();
    expect(articleMissing('weak', [mann, frau], ['alt'], true)).toBeUndefined();
  });
});
