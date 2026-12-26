import { describe, expect, it } from 'vitest';
import type { Note } from '../../src/core/types';
import { adjectiveMissing, adjectiveQuestions, adjectiveRungsOf, askedAdjective } from '../../src/tools/adjectiveDrills';
import { adjectiveTense } from '../../src/tools/lessonKeys';
import { checkTense, tenseGiven, tenseVerbOf, verbQuestions, type TenseVerb } from '../../src/tools/tenseCards';

const note = (id: string, deck: string, fields: Record<string, string>, tags: string[] = []): Note =>
  ({ id, deck, model: 'Omnilanguage', fields: { Meaning: id, ...fields }, tags });
const word = (n: Note): TenseVerb => tenseVerbOf(n)!;
const lines = (rows: Record<string, string>) => Object.entries(rows).map(([k, v]) => `${k}: ${v}`).join('<br>');
const cases = (rows: Record<string, [string, string]>) => lines(Object.fromEntries(Object.entries(rows).flatMap(([k, [sg, pl]]) => [[`${k} · singular`, sg], [`${k} · plural`, pl]])));
/** A random number that always picks the first: the first noun, preposition and adjective, and the singular. */
const first = () => 0.99 * 0;

// ==== Polish ====

const dom = word(note('dom', 'Polski', { Entry: 'dom', Gender: 'm', PartOfSpeech: 'noun', Forms: cases({
  nominative: ['dom', 'domy'], genitive: ['domu', 'domów'], dative: ['domowi', 'domom'], accusative: ['dom', 'domy'], instrumental: ['domem', 'domami'], locative: ['domu', 'domach'],
}) }));
const pan = word(note('pan', 'Polski', { Entry: 'ten pan', Gender: 'm', PartOfSpeech: 'noun', Forms: cases({
  nominative: ['pan', 'panowie'], genitive: ['pana', 'panów'], dative: ['panu', 'panom'], accusative: ['pana', 'panów'], instrumental: ['panem', 'panami'], locative: ['panu', 'panach'],
}) }));
const ksiazka = word(note('książka', 'Polski', { Entry: 'książka', Gender: 'f', PartOfSpeech: 'noun', Forms: cases({
  nominative: ['książka', 'książki'], genitive: ['książki', 'książek'], dative: ['książce', 'książkom'], accusative: ['książkę', 'książki'], instrumental: ['książką', 'książkami'], locative: ['książce', 'książkach'],
}) }));
const nowy = word(note('nowy', 'Polski', { Entry: 'nowy', PartOfSpeech: 'adjective', Forms: lines({
  'nominative · masculine': 'nowy', 'nominative · feminine': 'nowa', 'nominative · neuter': 'nowe', 'nominative · virile plural': 'nowi', 'nominative · plural': 'nowe',
  'genitive · masculine': 'nowego', 'genitive · feminine': 'nowej', 'genitive · plural': 'nowych',
  'dative · masculine': 'nowemu', 'dative · feminine': 'nowej', 'dative · plural': 'nowym',
  'accusative · masculine animate': 'nowego', 'accusative · masculine': 'nowy', 'accusative · feminine': 'nową', 'accusative · neuter': 'nowe', 'accusative · virile plural': 'nowych', 'accusative · plural': 'nowe',
  'instrumental · masculine': 'nowym', 'instrumental · feminine': 'nową', 'instrumental · plural': 'nowymi',
  'locative · masculine': 'nowym', 'locative · feminine': 'nowej', 'locative · plural': 'nowych',
}) }, ['cat::quality']));

/** Every question a card could ask, over many rounds. */
function all(language: Parameters<typeof adjectiveQuestions>[0], rung: string, words: TenseVerb[]) {
  const seen = new Map<string, ReturnType<typeof adjectiveQuestions>[number]>();
  let seed = 1;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 300; i++) for (const q of adjectiveQuestions(language, rung, words, [], random)) seen.set(`${q.prompt ?? q.entry} · ${q.key}`, q);
  return seen;
}

describe('an adjective is no tense or case card\'s word', () => {
  it('is flagged and asked by no tense or case card, though its lines are under the cases\' names', () => {
    expect(nowy.adjective).toBe(true);
    expect(verbQuestions('pl', nowy, 'genitive')).toEqual([]);
    expect(verbQuestions('pl', dom, 'genitive').length).toBe(2);
  });
});

describe('Polish adjectives with nouns', () => {
  it('asks only the cases taught, and a noun only where its own form has been', () => {
    const words = [dom, { ...pan, untaught: new Set(['genitive · singular']) }, ksiazka, nowy];
    const asked = (cases: string[]) => Array.from({ length: 40 }, () => adjectiveQuestions('pl', 'singular', words, [], Math.random, 3, [], cases)).flat();
    expect(new Set(asked(['genitive', 'instrumental']).map((q) => q.tense))).toEqual(new Set(['genitive', 'instrumental']));
    expect(new Set(asked(['genitive']).map((q) => q.noteId))).toEqual(new Set(['dom', 'książka']));
    expect(asked([])).toEqual([]);
  });

  it('asks the nouns not asked lately first', () => {
    const recent = ['dom|x', 'pan|x'];
    for (let i = 0; i < 20; i++) {
      const ids = adjectiveQuestions('pl', 'singular', [dom, pan, ksiazka, nowy], [], Math.random, 2, recent).map((q) => q.noteId);
      expect(ids.length).toBeGreaterThan(0);
      expect(ids).toContain('książka');
    }
  });
  it('asks a phrase after a preposition, typed in its case', () => {
    const qs = all('pl', 'singular', [dom, pan, ksiazka, nowy]);
    const z = [...qs.values()].find((q) => q.prompt === 'z + nowy dom');
    expect(z).toMatchObject({ answers: ['nowym domem'], tense: 'instrumental', takes: 'z takes the instrumental.' });
    // A masculine that's alive takes the genitive's form in the accusative; a two-way preposition is named by its meaning.
    const na = [...qs.values()].find((q) => q.prompt === 'na + nowy pan' && q.tense === 'accusative');
    expect(na?.answers).toEqual(['nowego pana']);
    expect(na?.takes).toBe('na, meaning onto, takes the accusative.');
    expect([...qs.values()].find((q) => q.prompt === 'bez + nowa książka')?.answers).toEqual(['nowej książki']);
    // The phrase in another case is named when it's typed.
    expect(z && tenseGiven('nowego domu', z)).toBe('genitive');
    expect(z && checkTense('nowym domem', z)).toBe('right');
  });

  it('takes the virile plural for a group with a man in it, and the plural otherwise', () => {
    const qs = [...all('pl', 'plural', [dom, pan, ksiazka, nowy]).values()];
    expect(qs.find((q) => q.prompt === 'z + nowi panowie')?.answers).toEqual(['nowymi panami']);
    expect(qs.find((q) => q.prompt === 'na + nowi panowie' && q.tense === 'accusative')?.answers).toEqual(['nowych panów']);
    expect(qs.find((q) => q.prompt === 'na + nowe domy' && q.tense === 'accusative')?.answers).toEqual(['nowe domy']);
  });

  it('waits for nouns with their cases and for adjectives tagged as a quality', () => {
    expect(adjectiveMissing('pl', 'singular', [dom, pan, ksiazka, nowy], [], false)).toBe('1 more adjective tagged as a quality with their forms filled in');
    const untagged = word({ ...nowy.note!, id: 'stary', tags: [] });
    expect(adjectiveMissing('pl', 'singular', [dom, nowy, untagged], [], false)).toBe('2 more nouns with their cases filled in and 1 more adjective tagged as a quality with their forms filled in');
    expect(adjectiveMissing('pl', 'singular', [dom, pan, nowy], [], true)).toBeUndefined();
    expect(adjectiveQuestions('pl', 'singular', [dom, pan, ksiazka, untagged], [], first)).toEqual([]);
  });
});

describe('Greek adjectives with nouns', () => {
  const dromos = word(note('road', 'Ελληνικά', { Entry: 'ο δρόμος', Gender: 'm', PartOfSpeech: 'noun', Forms: cases({
    nominative: ['δρόμος', 'δρόμοι'], genitive: ['δρόμου', 'δρόμων'], accusative: ['δρόμο', 'δρόμους'], vocative: ['δρόμε', 'δρόμοι'],
  }) }));
  const poli = word(note('city', 'Ελληνικά', { Entry: 'η πόλη', Gender: 'f', PartOfSpeech: 'noun', Forms: cases({
    nominative: ['πόλη', 'πόλεις'], genitive: ['πόλης', 'πόλεων'], accusative: ['πόλη', 'πόλεις'],
  }) }));
  const megalos = word(note('big', 'Ελληνικά', { Entry: 'μεγάλος', PartOfSpeech: 'adjective', Forms: lines(Object.fromEntries(
    (['nominative', 'genitive', 'accusative'] as const).flatMap((k) => {
      const f = { nominative: ['μεγάλος', 'μεγάλη', 'μεγάλο', 'μεγάλοι', 'μεγάλες', 'μεγάλα'], genitive: ['μεγάλου', 'μεγάλης', 'μεγάλου', 'μεγάλων', 'μεγάλων', 'μεγάλων'], accusative: ['μεγάλο', 'μεγάλη', 'μεγάλο', 'μεγάλους', 'μεγάλες', 'μεγάλα'] }[k];
      return ['masculine', 'feminine', 'neuter', 'masculine plural', 'feminine plural', 'neuter plural'].map((l, i) => [`${k} · ${l}`, f[i]]);
    }),
  )) }, ['cat::quality']));

  it('is said with its article, and σε (which joins its article) is never asked', () => {
    const qs = [...all('el', 'singular', [dromos, poli, megalos]).values()];
    expect(qs.find((q) => q.prompt === 'για + ο μεγάλος δρόμος')?.answers).toEqual(['τον μεγάλο δρόμο']);
    // The accusative feminine article drops its ν before most consonants: both are right.
    expect(qs.find((q) => q.prompt === 'για + η μεγάλη πόλη')?.answers).toEqual(['την μεγάλη πόλη', 'τη μεγάλη πόλη']);
    expect(qs.find((q) => q.prompt === 'λόγω + ο μεγάλος δρόμος')?.answers).toEqual(['του μεγάλου δρόμου']);
    expect(qs.some((q) => q.prompt?.startsWith('σε '))).toBe(false);
  });
});

describe('Norwegian adjectives', () => {
  const bil = word(note('car', 'Norsk', { Entry: 'en bil', Gender: 'm', PartOfSpeech: 'noun', Forms: lines({ 'definite · singular': 'bilen', 'indefinite · plural': 'biler', 'definite · plural': 'bilene' }) }));
  const hus = word(note('house', 'Norsk', { Entry: 'et hus', Gender: 'n', PartOfSpeech: 'noun', Forms: lines({ 'definite · singular': 'huset', 'indefinite · plural': 'hus', 'definite · plural': 'husene' }) }));
  const bok = word(note('book', 'Norsk', { Entry: 'ei bok', Gender: 'f', PartOfSpeech: 'noun', Forms: lines({ 'definite · singular': 'boken', 'indefinite · plural': 'bøker', 'definite · plural': 'bøkene' }) }));
  const liten = word(note('small', 'Norsk', { Entry: 'liten', PartOfSpeech: 'adjective', Forms: lines({ 'indefinite · neuter': 'lite', 'indefinite · plural': 'små', 'definite · singular': 'lille' }) }, ['cat::quality']));

  it('takes -t on a neuter, and its plural after to, tre or mange', () => {
    const qs = [...all('nb', 'indefinite', [bil, hus, bok, liten]).values()];
    expect(qs.find((q) => q.prompt === 'a + liten + hus')?.answers).toEqual(['et lite hus']);
    expect(qs.find((q) => q.prompt === 'a + liten + bok')?.answers).toEqual(['ei lita bok', 'en liten bok']);
    expect(qs.find((q) => q.prompt === 'mange + liten + biler')?.answers).toEqual(['mange små biler']);
  });

  it('says which adjective a question asks, and the lesson its kind is in', () => {
    const [q] = adjectiveQuestions('nb', 'definite', [bil, liten], []);
    expect(askedAdjective('nb', q)).toEqual({ noteId: 'small', tense: adjectiveTense('indefinite') });
    expect(askedAdjective('ja', { key: 'past · plain', noteId: 'quiet' })).toEqual({ noteId: 'quiet', tense: adjectiveTense('negative') });
    expect(askedAdjective('pl', { key: 'pl|dla|x', noteId: 'dom' })).toBeUndefined();
  });

  it('marks the definite twice: den, det or de, and the noun\'s own definite', () => {
    const qs = [...all('nb', 'definite', [bil, hus, bok, liten]).values()];
    expect(qs.find((q) => q.prompt === 'the + liten + hus')?.answers).toEqual(['det lille huset']);
    expect(qs.find((q) => q.prompt === 'the + liten + bok')?.answers).toEqual(['den lille boken', 'den lille boka']);
    expect(qs.find((q) => q.prompt === 'the + liten + biler')?.answers).toEqual(['de små bilene']);
  });
});

describe('Japanese adjectives', () => {
  const takai = word(note('expensive', '日本語', { Entry: '高い', PartOfSpeech: 'adjective', Forms: lines({
    'negative · plain': '高くない / たかくない', 'past · plain': '高かった / たかかった', 'negative · plain past': '高くなかった / たかくなかった', 'te-form · plain': '高くて / たかくて',
  }) }));
  const shizuka = word(note('quiet', '日本語', { Entry: '静か', PartOfSpeech: 'adjective', Forms: lines({
    'negative · plain': '静かじゃない / 静かではない', 'past · plain': '静かだった', 'negative · plain past': '静かじゃなかった', 'before a noun · plain': '静かな',
  }) }));

  it('asks an adjective\'s own forms, no tag needed, and names another form typed', () => {
    const qs = adjectiveQuestions('ja', 'negative', [takai, shizuka], [], Math.random);
    expect(qs.length).toBe(3);
    expect(new Set(qs.map((q) => q.noteId))).toEqual(new Set(['expensive', 'quiet']));
    const neg = [...all('ja', 'negative', [takai, shizuka]).values()].find((q) => q.noteId === 'expensive' && q.key === 'negative · plain')!;
    expect([neg.entry, neg.tense, neg.person, neg.answers]).toEqual(['高い', 'negative', 'plain', ['高くない', 'たかくない']]);
    expect(tenseGiven('高かった', neg)).toBe('past · plain');
    expect(adjectiveMissing('ja', 'negative', [takai, shizuka], [], false)).toBe('1 more adjective with their forms filled in');
  });

  it("asks none of an adjective whose kind hasn't been taught in that card's lesson", () => {
    const later = { ...shizuka, untaught: new Set([adjectiveTense('negative')]) };
    expect(new Set([...all('ja', 'negative', [takai, later]).values()].map((q) => q.noteId))).toEqual(new Set(['expensive']));
    expect([...all('ja', 'linking', [takai, later]).values()].some((q) => q.noteId === 'quiet')).toBe(true);
  });

  it('has three cards, each after the one before', () => {
    expect(adjectiveRungsOf('ja').map((r) => r.rung)).toEqual(['negative', 'polite', 'linking']);
  });
});
