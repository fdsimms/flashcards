import { describe, expect, it } from 'vitest';
import { grammarPoint } from '../../../src/core/grammar';
import { bookPage } from '../../../src/tools/grammarBook/book';
import { deckLanguages, elsewhere, ELSEWHERE_PAGES } from '../../../src/tools/grammarBook/elsewhere';
import { omniNote } from '../../support/fixtures';
import { OKNO } from './words';

describe('the same idea in other languages', () => {
  it('is on pages the book has, about points the catalog has in another language', () => {
    for (const { page, points, languages, lines } of ELSEWHERE_PAGES) {
      const language = bookPage(page)?.language;
      expect(language, page).toBeDefined();
      for (const id of points) expect([undefined, language], `${page}: ${id}`).not.toContain(grammarPoint(id)?.language);
      expect(languages, page).not.toContain(language);
      expect(new Set(points).size, page).toBe(points.length);
      for (const line of lines) expect(line).toMatch(/^[^\u2014]+\.$/);
    }
  });

  it('shows only the learner\'s own languages', () => {
    expect(elsewhere('pl.genitive', new Set(['ru', 'pl'])).map((e) => [e.point, e.example])).toEqual([['ru.genitive', 'книга брата, нет времени, пять рублей']]);
    expect(elsewhere('pl.genitive', new Set(['pl']))).toEqual([]);
    expect(elsewhere('pl.book.gender', new Set(['ru']))).toEqual([]);
  });

  it('has its own example for what the catalog has no point about', () => {
    expect(elsewhere('th.classifiers', new Set(['th', 'ja']))).toEqual([{ language: 'ja', name: 'Counters', example: 'コーヒー二杯', english: 'two coffees', line: expect.stringContaining('The same idea') }]);
  });

  it('knows the languages there are decks for', () => {
    expect([...deckLanguages([OKNO, { ...omniNote({ Entry: 'кот', Language: 'russian' }), id: 'k', tags: [] }])].sort()).toEqual(['pl', 'ru']);
  });
});
