import { deckNameLanguage } from '../../core/cards';
import { grammarPoint, grammarPointsFor, type GrammarPointInfo } from '../../core/grammar';
import type { Language } from '../../reader/api';
import { POLISH_BOOK } from './polish';
import { RUSSIAN_BOOK } from './russian';
import { THAI_BOOK } from './thai';
import type { CaseGuide, GrammarBook, OwnPage } from './types';

/** The languages with a grammar book. The others keep the Grammar tool's list of points. */
export const GRAMMAR_BOOKS: Partial<Record<Language, GrammarBook>> = { pl: POLISH_BOOK, ru: RUSSIAN_BOOK, th: THAI_BOOK };

export const grammarBook = (language: Language): GrammarBook | undefined => GRAMMAR_BOOKS[language];

/** The language of a deck that has a grammar book, for the deck's overview: undefined for any other deck. */
export function deckBook(deck: string): Language | undefined {
  const code = deckNameLanguage(deck)?.split('-')[0] as Language | undefined;
  return code && GRAMMAR_BOOKS[code] ? code : undefined;
}

/** A page as the contents and its links show it: one of the catalog's points, or the book's own. */
export interface BookPage {
  id: string;
  language: Language;
  name: string;
  note: string;
  point?: GrammarPointInfo;
  own?: OwnPage;
}

const OWN = new Map(Object.values(GRAMMAR_BOOKS).flatMap((book) => book.pages.map((own): [string, BookPage] => [own.id, { id: own.id, language: book.language, name: own.name, note: own.note, own }])));

/** The page of that id in a language's book: undefined for a point of a language with no book, which still has its own screen. */
export function bookPage(id: string): BookPage | undefined {
  const own = OWN.get(id);
  if (own) return own;
  const point = grammarPoint(id);
  return point && GRAMMAR_BOOKS[point.language] ? { id, language: point.language, name: point.name, note: point.note, point } : undefined;
}

export interface BookChapter { name: string; pages: BookPage[] }

/** The chapter for points Claude wrote (`GrammarPointInfo.written`), which no chapter was written around. */
export const WRITTEN_CHAPTER = 'More';

/** A language's chapters, with their pages. A point the book doesn't place, one Claude wrote, is in a last chapter. */
export function bookChapters(language: Language): BookChapter[] {
  const book = GRAMMAR_BOOKS[language];
  if (!book) return [];
  const placed = new Set(book.chapters.flatMap((ch) => ch.pages));
  const pagesOf = (ids: readonly string[]) => ids.flatMap((id) => bookPage(id) ?? []);
  const chapters = book.chapters.map((ch) => ({ name: ch.name, pages: pagesOf(ch.pages) }));
  const more = pagesOf(grammarPointsFor(language).map((p) => p.id).filter((id) => !placed.has(id)));
  return more.length > 0 ? [...chapters, { name: WRITTEN_CHAPTER, pages: more }] : chapters;
}

/** Every page of a language's book, in the book's order. */
export const bookPages = (language: Language): BookPage[] => bookChapters(language).flatMap((ch) => ch.pages);

/** Pages worth comparing one with. A page's own list, and the pages that list it: a new page is linked from the older one without editing it. */
export function relatedPages(id: string): BookPage[] {
  const page = bookPage(id);
  if (!page) return [];
  const own = page.point?.related ?? page.own?.related ?? [];
  const back = page.point ? (GRAMMAR_BOOKS[page.language]?.pages ?? []).filter((p) => p.related?.includes(id)).map((p) => p.id) : [];
  return [...new Set([...own, ...back])].filter((other) => other !== id).flatMap((other) => bookPage(other) ?? []);
}

/** Where a page opens: a point's own screen, the book's page, or the screen the app already had for it. */
export function pageRoute(id: string): { pathname: '/read-grammar-point' | '/grammar-page' | '/sounds'; params: Record<string, string> } {
  const page = bookPage(id);
  if (page?.own?.screen === 'sounds') return { pathname: '/sounds', params: { language: page.language } };
  return { pathname: page?.own ? '/grammar-page' : '/read-grammar-point', params: { id } };
}

/** Whether a point's page has anything to show: a book's is all in the app, any other needs Read & Listen on. */
export const pageOpens = (id: string, readerOn: boolean): boolean => readerOn || !!bookPage(id);

/** What the case a page is about is for and how its endings go, and whether the page is about the plural. */
export function caseOfPage(id: string): { guide: CaseGuide; plural: boolean } | undefined {
  const page = bookPage(id);
  const cases = page ? GRAMMAR_BOOKS[page.language]?.cases ?? [] : [];
  const guide = cases.find((g) => g.page === id || g.pluralPage === id);
  return guide ? { guide, plural: guide.page !== id } : undefined;
}
