import { describe, expect, it } from 'vitest';
import { phraseTense, pl, sg } from '../../src/tools/lessonKeys';
import { phraseMiss, phrasesIn } from '../../src/tools/phraseLessons';
import { studiedVerbs } from '../../src/tools/verbTeaching';
import { adjectiveNote, GERMAN, NOWY, POLISH } from '../support/nouns';
import { wordCard } from '../support/verbs';

const words = (notes: Parameters<typeof studiedVerbs>[0]) => studiedVerbs(notes, [...notes].map((n) => wordCard(n.id)), 'Deck');
const german = words([...Object.values(GERMAN), adjectiveNote('alt', {})]);
const polish = words([...Object.values(POLISH), NOWY]);
const all = () => true;
const shown = (list: ReturnType<typeof phrasesIn>, tense: string) => list.map((p) => `${p.entry}: ${p.cells[tense].join('/')}`);

describe('the phrases a lesson is practiced with', () => {
  it("are the deck's nouns with the article, one gender after another, then in the plural", () => {
    const tense = phraseTense('definite');
    expect(shown(phrasesIn('de', tense, 'dative', german, all), tense)).toEqual(['der Tisch: dem Tisch', 'die Tische: den Tischen', 'die Lampe: der Lampe', 'das Auto: dem Auto', 'die Lampen: den Lampen', 'die Autos: den Autos']);
  });

  it("have the noun's meaning, but not in the plural, which it isn't", () => {
    const tense = phraseTense('definite');
    expect(phrasesIn('de', tense, 'dative', german, all).slice(0, 2).map((p) => [p.entry, p.meaning])).toEqual([['der Tisch', 'the Tisch'], ['die Tische', '']]);
  });

  it('have an adjective of the deck where the lesson is on those, and none without one', () => {
    const tense = phraseTense('weak');
    expect(shown(phrasesIn('de', tense, 'accusative', german, all), tense)[0]).toBe('der alte Tisch: den alten Tisch');
    expect(phrasesIn('de', tense, 'accusative', words(Object.values(GERMAN)), all)).toEqual([]);
  });

  it("have ein only in the singular", () => {
    const tense = phraseTense('indefinite');
    const list = phrasesIn('de', tense, 'accusative', german, all);
    expect(list.some((p) => /^ein/.test(p.entry))).toBe(true);
    expect(list.filter((p) => p.noteId.includes('|plural|')).every((p) => /^(kein|mein)/.test(p.entry))).toBe(true);
  });

  it("use only the nouns whose own form there has been taught", () => {
    const tense = phraseTense('singular');
    const list = phrasesIn('pl', tense, 'genitive', polish, (noteId, key) => key === sg('genitive') && ['lampa', 'kot'].includes(noteId));
    expect(shown(list, tense).sort()).toEqual(['nowa lampa: nowej lampy', 'nowy kot: nowego kota']);
    // The plural's rung asks after the plural's own lessons.
    const asked: string[] = [];
    phrasesIn('pl', phraseTense('plural'), 'genitive', polish, (_, key) => { asked.push(key); return false; });
    expect(asked.every((key) => key === pl('genitive'))).toBe(true);
  });
});

describe('a phrase in the wrong case', () => {
  it('is told by that case', () => {
    const tense = phraseTense('definite');
    const [tisch] = phrasesIn('de', tense, 'dative', german, all);
    expect(phraseMiss(tisch, 'den  Tisch')).toBe('den Tisch is the accusative.');
    expect(phraseMiss(tisch, 'der Tisch')).toBe('der Tisch is the nominative.');
    expect([phraseMiss(tisch, 'dem Tisch'), phraseMiss(tisch, 'das Tisch')]).toEqual([undefined, undefined]);
    const lampe = phrasesIn('de', tense, 'dative', german, all).find((p) => p.entry === 'die Lampe')!;
    expect(phraseMiss(lampe, 'die Lampe')).toBe('die Lampe is the nominative and the accusative.');
  });
});
