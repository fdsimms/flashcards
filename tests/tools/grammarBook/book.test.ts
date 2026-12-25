import { afterEach, describe, expect, it } from 'vitest';
import { explanationBlocks, grammarPoint, grammarPointsFor, setWrittenPoints } from '../../../src/core/grammar';
import { practiceKinds } from '../../../src/core/grammarDrills';
import { contrastSetsFor } from '../../../src/tools/contrasts';
import { bookChapters, bookPage, bookPages, caseOfPage, deckBook, GRAMMAR_BOOKS, pageOpens, pageRoute, relatedPages, WRITTEN_CHAPTER } from '../../../src/tools/grammarBook/book';
import type { GrammarBook } from '../../../src/tools/grammarBook/types';
import type { Language } from '../../../src/reader/api';

const books = Object.entries(GRAMMAR_BOOKS) as [Language, GrammarBook][];

afterEach(() => setWrittenPoints([]));

describe.each(books)('the %s grammar book', (language, book) => {
  const placed = book.chapters.flatMap((ch) => ch.pages);

  it('has every point of the catalog and every page of its own in one chapter, once', () => {
    expect([...placed].sort()).toEqual([...grammarPointsFor(language).map((p) => p.id), ...book.pages.map((p) => p.id)].sort());
    expect(new Set(placed).size).toBe(placed.length);
  });

  it('names its own pages apart from the points', () => {
    for (const p of book.pages) {
      expect(p.id).toMatch(new RegExp(`^${language}\\.book\\.`));
      expect(grammarPoint(p.id), p.id).toBeUndefined();
    }
  });

  it('links only to pages it has', () => {
    const linked = [
      ...book.pages.flatMap((p) => p.related ?? []), ...book.goals.flatMap((g) => g.rows.map((r) => r.page)),
      ...book.cases.flatMap((c) => [c.page, c.pluralPage].filter((id): id is string => !!id)), ...Object.keys(book.keywords),
    ];
    for (const id of linked) expect(placed, id).toContain(id);
    for (const p of book.pages) expect(p.related ?? [], p.id).not.toContain(p.id);
  });

  it('opens on a chapter it has', () => {
    expect(book.chapters.map((ch) => ch.name)).toContain(book.firstOpen);
  });

  it('drills only points that have a drill', () => {
    for (const p of book.pages) {
      const points = p.practice?.params?.points;
      for (const id of points ? (JSON.parse(points) as string[]) : []) expect(practiceKinds(grammarPoint(id)!), `${p.id}: ${id}`).not.toEqual([]);
    }
  });

  it('gives each of its own pages something to read', () => {
    for (const p of book.pages) expect(!!p.explanation || !!p.contrast || !!p.screen || !!p.shows, p.id).toBe(true);
  });

  it('has a page for every Which word fits set', () => {
    expect(book.pages.flatMap((p) => p.contrast ?? [])).toEqual(contrastSetsFor(language).map((s) => s.id));
  });

  it('is written as the catalog is: words marked and closed, no em dashes, tables of one width', () => {
    const texts = [
      ...book.pages.flatMap((p) => [p.name, p.note, p.explanation, p.more ?? '']), ...book.chapters.map((c) => c.name),
      ...book.goals.flatMap((g) => [g.name, ...g.rows.flatMap((r) => [r.goal, r.example, r.english ?? ''])]),
      ...book.cases.flatMap((c) => [c.use, c.after ?? '', c.one, c.many, ...(c.uses ?? []).flatMap((u) => [u.what, u.text, u.english])]),
      ...Object.values(book.lookUp).flat(), ...(book.smallWords ?? []).flatMap((w) => [w.means, ...w.uses.flatMap((u) => [u.where, u.means, u.text, u.english])]),
      ...(book.ways ?? []).flatMap((w) => [w.note ?? '', ...w.rows.flatMap((r) => [r.when, r.text, r.english])]),
    ];
    for (const t of texts) {
      expect(t).not.toMatch(/[\u2014\u2013]| · /);
      expect(t.split('**').length % 2, `unclosed ** in ${t.slice(0, 60)}`).toBe(1);
    }
    for (const p of book.pages) {
      expect(p.note, p.id).not.toMatch(/[:.]$/);
      for (const b of [p.explanation, p.more ?? ''].flatMap(explanationBlocks)) {
        if (b.kind === 'table') for (const row of b.table.rows) expect(row.length, `${p.id}: ${row.map((r) => r.map((x) => x.text).join('')).join(' | ')}`).toBe(b.table.head.length);
      }
    }
  });
});

describe('the Polish book', () => {
  it('is nine chapters and fifty pages', () => {
    expect(bookChapters('pl').map((ch) => [ch.name, ch.pages.length])).toEqual([
      ['Sounds and spelling', 3], ['Nouns', 3], ['Cases', 8], ['Describing things', 5], ['Pronouns', 3], ['Verbs', 10], ['Building a sentence', 8], ['Numbers and time', 3], ['Easily mixed up', 7],
    ]);
    expect(bookPages('pl')).toHaveLength(50);
  });

  it('puts a point Claude wrote in a last chapter', () => {
    setWrittenPoints([{ id: 'pl.c1', language: 'pl', name: 'Oby', note: 'Hoping for something', example: 'Oby było ładnie.', explanation: '**Oby** ...', related: [], level: 40 } as never]);
    const last = bookChapters('pl').at(-1)!;
    expect([last.name, last.pages.map((p) => p.id)]).toEqual([WRITTEN_CHAPTER, ['pl.c1']]);
  });

  it('opens each page where it is: a point, the book\'s own page, or the sound guide', () => {
    expect(pageRoute('pl.genitive')).toEqual({ pathname: '/read-grammar-point', params: { id: 'pl.genitive' } });
    expect(pageRoute('pl.book.gender')).toEqual({ pathname: '/grammar-page', params: { id: 'pl.book.gender' } });
    expect(pageRoute('pl.book.sounds')).toEqual({ pathname: '/sounds', params: { language: 'pl' } });
  });

  it('links a point to the book\'s pages that name it', () => {
    expect(relatedPages('pl.motion').map((p) => p.id)).toEqual(['pl.genitive', 'pl.perfective', 'pl.book.governors', 'pl.book.walk', 'pl.book.ride']);
    expect(relatedPages('pl.book.gender').map((p) => p.id)).toEqual(['pl.book.adjectives', 'pl.plural', 'pl.accusative']);
  });

  it('knows which case a page is about', () => {
    expect(caseOfPage('pl.genitive')).toMatchObject({ guide: { case: 'genitive' }, plural: false });
    expect(caseOfPage('pl.plural')).toMatchObject({ guide: { case: 'nominative' }, plural: true });
    expect(caseOfPage('pl.past')).toBeUndefined();
  });

  it('is the book of a deck named for its language, at any depth', () => {
    expect(['Polski', '👅 Languages::💈 Polski::Odmiana', 'Languages', 'Ελληνικά', 'Trivia'].map(deckBook)).toEqual(['pl', 'pl', undefined, undefined, undefined]);
  });
  it('opens with Read & Listen off, which another language\'s point does not', () => {
    expect([pageOpens('pl.genitive', false), pageOpens('pl.book.gender', false), pageOpens('de.cases', false), pageOpens('de.cases', true)]).toEqual([true, true, false, true]);
  });
  it('has no page for a language with no book', () => {
    expect(bookPage('de.cases')).toBeUndefined();
    expect(bookChapters('de')).toEqual([]);
  });
});

describe('the Russian book', () => {
  it('is eleven chapters and fifty-five pages', () => {
    expect(bookChapters('ru').map((ch) => [ch.name, ch.pages.length])).toEqual([
      ['Letters and sounds', 3], ['Nouns', 2], ['Cases', 8], ['Describing things', 6], ['Pronouns', 3], ['Verbs', 10], ['Going places', 3], ['Sentences without "I"', 4], ['Building a sentence', 9], ['Numbers and time', 3], ['Easily mixed up', 4],
    ]);
    expect(bookPages('ru')).toHaveLength(55);
  });
  it('gives every example of the goals in English, which its letters don\'t give away', () => {
    for (const g of GRAMMAR_BOOKS.ru!.goals) for (const r of g.rows) expect(r.english, r.goal).toBeTruthy();
  });
  it('knows which case a page is about', () => {
    expect(caseOfPage('ru.prepositional')).toMatchObject({ guide: { case: 'prepositional' }, plural: false });
    expect(caseOfPage('ru.plural')).toMatchObject({ guide: { case: 'nominative' }, plural: true });
  });
  it('is the book of a Russian deck', () => {
    expect(deckBook('👅 Languages::🪆 Русский')).toBe('ru');
  });
});

describe('the Thai book', () => {
  it('is twelve chapters and seventy-two pages', () => {
    expect(bookChapters('th').map((ch) => [ch.name, ch.pages.length])).toEqual([
      ['Letters and tones', 4], ['Building a sentence', 6], ['People and politeness', 3], ['Counting and pointing out', 4], ['Describing things', 7], ['When it happens', 10],
      ['Can, want and must', 8], ['Asking', 3], ['Where and which way', 3], ['Joining ideas', 10], ['Numbers and time', 3], ['Easily mixed up', 11],
    ]);
    expect(bookPages('th')).toHaveLength(72);
  });
  it('gives every example of the goals in English, which its letters don\'t give away', () => {
    for (const g of GRAMMAR_BOOKS.th!.goals) for (const r of g.rows) expect(r.english, r.goal).toBeTruthy();
  });
  it('is the book of a Thai deck', () => {
    expect(deckBook('👅 Languages::🐘 ภาษาไทย')).toBe('th');
  });
});
