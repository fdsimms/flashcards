import { describe, expect, it } from 'vitest';
import { whyForm } from '../../../src/tools/grammarBook/why';

/** `sentence` split as the server splits a line, and the word tapped in it. */
function why(sentence: string, word: string, id: string, helper?: string) {
  const pieces = sentence.split(/(\s+|[.,!?])/).filter(Boolean);
  return whyForm('pl', { form: { id, helper }, word, sentence: pieces, at: pieces.indexOf(word) });
}
const reason = (...a: Parameters<typeof why>) => why(...a)?.reason;
const pages = (...a: Parameters<typeof why>) => why(...a)?.pages.map((p) => p.id);

describe('a word a preposition or a verb governs', () => {
  it('says which, and links the case and the words that take one', () => {
    expect(reason('Kawa bez mleka.', 'mleka', 'genitive', 'bez')).toBe('**Bez** takes the genitive.');
    expect(pages('Kawa bez mleka.', 'mleka', 'genitive', 'bez')).toEqual(['pl.genitive', 'pl.book.governors']);
    expect(reason('Pomagam siostrze.', 'siostrze', 'dative', 'Pomagam')).toBe('**Pomagam** takes the dative.');
  });
  it('says what each case means after one that takes two', () => {
    expect(reason('Książka leży na stole.', 'stole', 'locative', 'na')).toBe("**Na** takes two cases. Here it's the locative, for where something is. The accusative is for where it's going, or what it's for.");
    expect(reason('Idę ze szkoły.', 'szkoły', 'genitive', 'ze')).toContain('Here it\'s the genitive, for "from" or "out of".');
  });
});

describe('a genitive with nothing before it that the server names', () => {
  it('is put down to a negative', () => {
    expect(reason('W domu nie ma chleba.', 'chleba', 'genitive')).toContain('**Nie ma**');
    expect(pages('W domu nie ma chleba.', 'chleba', 'genitive')).toEqual(['pl.negation', 'pl.genitive']);
    expect(reason('Nie mam kawy.', 'kawy', 'genitive')).toContain('After **nie** and a verb');
    expect(reason('Nie mam dobrej kawy.', 'kawy', 'genitive')).toContain('After **nie** and a verb');
    expect(reason('Nie mam dobrej kawy.', 'dobrej', 'genitive')).toContain('After **nie** and a verb');
    expect(reason('Nie lubię pić kawy.', 'kawy', 'genitive')).toContain('After **nie** and a verb');
  });
  it('is put down to a number or an amount', () => {
    expect(reason('Mam pięć kotów.', 'kotów', 'genitive')).toContain('After five and up');
    expect(reason('Mam 12 kotów.', 'kotów', 'genitive')).toContain('After five and up');
    expect(reason('Tu jest dużo ludzi.', 'ludzi', 'genitive')).toContain('**Dużo** says how much');
    expect(reason('Mam dwóch braci.', 'braci', 'genitive')).toContain('**dwóch**');
  });
  it('is not put down to a negative it has nothing to do with', () => {
    // brata belongs to książki, and a comma starts another clause.
    expect(reason('Nie mam książki brata.', 'brata', 'genitive')).toBeUndefined();
    expect(reason('Nie wiem, to dom brata.', 'brata', 'genitive')).toBeUndefined();
    expect(reason('Mam 22 kota.', 'kota', 'genitive')).toBeUndefined();
  });
  it('gives what the genitive is for where nothing settles it', () => {
    const it = why('To dom brata.', 'brata', 'genitive');
    expect(it?.uses?.map((u) => u.text)).toContain('dom brata');
    expect(it?.pages.map((p) => p.id)).toEqual(['pl.genitive', 'pl.book.cases']);
  });
});

it('says what someone is after być', () => {
  expect(reason('Mój ojciec jest lekarzem.', 'lekarzem', 'instrumental')).toBe('What someone is comes after **jest** in the instrumental.');
  expect(reason('Jadę autobusem.', 'autobusem', 'instrumental')).toBeUndefined();
});

it('links a tense to its page, with nothing to explain', () => {
  expect(why('Wczoraj czytałem.', 'czytałem', 'past')).toEqual({ pages: [expect.objectContaining({ id: 'pl.past' })] });
});

it('links the plain form to every case', () => {
  expect(pages('Kot śpi.', 'Kot', 'nominative')).toEqual(['pl.book.cases']);
});

it('has nothing to say in a language with no book', () => {
  expect(whyForm('de', { form: { id: 'dative', helper: 'mit' }, word: 'Kindern', sentence: ['mit', ' ', 'Kindern'], at: 2 })).toBeUndefined();
});
