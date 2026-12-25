import { describe, expect, it } from 'vitest';
import { cutStressed, markStress, needsStress, shownStress, unstressed } from '../../../src/tools/russian/stress';
import { STRESS_BY_PAGE, STRESS_WORDS } from '../../../src/tools/russian/stressWords';
import { bookPage } from '../../../src/tools/grammarBook/book';
import { russianBookLines } from '../../support/russianBook';

describe('markStress', () => {
  it('marks each word, whatever its capitals and wherever its letters are bold', () => {
    expect(markStress('Она читает книгу.')).toBe('Она́ чита́ет кни́гу.');
    expect(markStress('я чита**ю**, книг**у**, **на**писать')).toBe('я чита́**ю**, кни́г**у**, **на**писа́ть');
    expect(markStress('**по-русски**')).toBe('**по-ру́сски**');
  });
  it('leaves a word with one vowel or with ё, an ending and a prefix', () => {
    for (const plain of ['Он ждёт нас.', 'пришёл', '**-ами**', 'при-: arriving', 'за-', '**-ого**']) expect(markStress(plain), plain).toBe(plain);
  });
  it('leaves a word marked already, and one the list doesn\'t have', () => {
    expect(markStress('дома́ и небоскрёб, экскаватор')).toBe('дома́ и небоскрёб, экскаватор');
  });
  it('reads a spelling with two stresses by its page, or by the words beside it', () => {
    expect([markStress('море, моря', 'ru.plural'), markStress('моря', 'ru.genitive')]).toEqual(['мо́ре, моря́', 'мо́ря']);
    expect([markStress('Не было воды.'), markStress('Это было вчера.')]).toEqual(['Не́ бы́ло воды́.', 'Э́то бы́ло вчера́.']);
    expect(markStress('Я иду с другом.')).toBe('Я иду́ с дру́гом.');
  });
  it('is only for Russian', () => {
    expect(shownStress('pl', 'она')).toBe('она');
    expect(shownStress('ru', 'она')).toBe('она́');
  });
});

describe('unstressed', () => {
  it('takes the mark off and nothing else', () => {
    expect(unstressed('мо́й чёрный за́мок')).toBe('мой чёрный замок');
  });
});

describe('cutStressed', () => {
  it('cuts the marked text where the plain pieces are', () => {
    expect(cutStressed('Он вы́шел из ко́мнаты.', ['Он ', 'вы', 'шел', ' ', 'из', ' ', 'комнаты', '.'])).toEqual(['Он ', 'вы́', 'шел', ' ', 'из', ' ', 'ко́мнаты', '.']);
    expect(cutStressed('молоко́', ['молоко'])).toEqual(['молоко́']);
  });
  it('gives the pieces back when they don\'t spell it', () => {
    expect(cutStressed('молоко́', ['моло'])).toEqual(['моло']);
  });
});

describe('the book\'s Russian', () => {
  it('has its stress on every word shown', () => {
    const plain = russianBookLines().flatMap(({ page, text }) => {
      const shown = markStress(text, page).replace(/\*\*/g, '');
      return [...shown.matchAll(/[а-яё\u0301]+(?:-[а-яё\u0301]+)*/gi)]
        .filter((m) => shown[m.index - 1] !== '-' && shown[m.index + m[0].length] !== '-' && needsStress(m[0]))
        .map((m) => `${page ?? ''}: ${m[0]} in "${shown.slice(Math.max(0, m.index - 20), m.index + 30)}"`);
    });
    // Look the word up (Wiktionary's headword line or its table of forms) and add it to stressWords.ts, in its place.
    expect(plain).toEqual([]);
  });
  it('is the same words with the marks taken off', () => {
    for (const { page, text } of russianBookLines()) expect(unstressed(markStress(text, page))).toBe(unstressed(text));
  });
});

describe('the word list', () => {
  const words = STRESS_WORDS.trim().split(/\s+/);
  it('has each word once, with one mark, on a vowel', () => {
    expect(new Set(words.map(unstressed)).size).toBe(words.length);
    for (const w of [...words, ...Object.values(STRESS_BY_PAGE).flatMap((s) => s.split(' '))]) expect(w).toMatch(/^[а-я-]*[аеиоуыэюя]\u0301[а-я-]*$/);
  });
  it('has pages the book has, for the words that go by one', () => {
    for (const id of Object.keys(STRESS_BY_PAGE)) expect(bookPage(id), id).toBeDefined();
  });
});
