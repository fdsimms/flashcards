import { expect, it } from 'vitest';
import { bookPage } from '../../../src/tools/grammarBook/book';
import { pageText } from '../../../src/tools/grammarBook/pageText';

const text = (id: string) => pageText(bookPage(id)!.own!);

it('is the page\'s explanation, with what its screen draws', () => {
  expect(text('pl.book.gender')).toBe(bookPage('pl.book.gender')!.own!.explanation);
  expect(text('ru.book.pairs')).toMatch(/come in twos[^]*Он весь вечер читал\.[^]*How the second verb is made/);
  expect(text('ru.book.going')).toMatch(/Я иду в магазин\.[^]*Он пришёл домой\.[^]*Once, or again and again/);
  expect(text('ru.book.walk')).toContain('**идти**');
  expect(text('th.book.dai')).toContain('**ได้**');
});
