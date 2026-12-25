import type { Language } from '../../reader/api';
import { NO_STRESS, STRESS_BY_PAGE, STRESS_PHRASES, STRESS_WORDS } from './stressWords';

/**
 * The stress mark on the grammar book's Russian (кни́га бра́та), put on as it's shown. The text itself stays plain
 * everywhere else: the catalog the server shares, what's said aloud, glossed, looked up and compared. The marks come from
 * one checked list (stressWords.ts), so a word reads the same on every page, and tests/tools/russian/stress.test.ts
 * fails on a word in the book that the list doesn't have.
 */

const ACUTE = '\u0301';
/** A Russian word as an explanation writes it: `чита**ю**` is one word, and so is по-русски. */
const WORD = /[а-яё\u0301]+(?:(?:\*\*|-)[а-яё\u0301]+)*/gi;
const VOWEL = /[аеёиоуыэюя]/gi;

/** Text without its stress marks, as it is stored, said and compared. й is one letter in it, so only the mark goes. */
export const unstressed = (text: string): string => (text.includes(ACUTE) ? text.replace(/\u0301/g, '') : text);

const listed = (line: string): string[] => line.split(/\s+/).filter(Boolean);
const byPlain = (words: readonly string[]): ReadonlyMap<string, string> => new Map(words.map((w) => [unstressed(w), w]));

const WORDS = byPlain(listed(STRESS_WORDS));
const PAGES: Readonly<Record<string, ReadonlyMap<string, string>>> = Object.fromEntries(Object.entries(STRESS_BY_PAGE).map(([page, words]) => [page, byPlain(listed(words))]));

/** Whether a word needs a mark and has none: one with a single vowel, or with ё, says its own stress. */
export const needsStress = (word: string): boolean => (word.match(VOWEL)?.length ?? 0) > 1 && !/ё/i.test(word) && !word.includes(ACUTE) && !NO_STRESS.has(word.toLowerCase());

/** `raw` (which may have `**` in it and capitals) with the marks of `marked`, the same letters in small. */
function withMarks(raw: string, marked: string): string {
  let out = '';
  let at = 0;
  for (const letter of raw) {
    out += letter;
    if (letter === '*') continue;
    at++;
    if (marked[at] === ACUTE) { out += ACUTE; at++; }
  }
  return out;
}

const PHRASES = STRESS_PHRASES.map((marked) => ({ marked, find: new RegExp(`(^|[^а-яё])(${unstressed(marked)})(?![а-яё])`, 'gi') }));

/**
 * Russian text with every word's stress marked, marked up as an explanation is or not. A word already marked stays as
 * written: a page's own text marks за́мок where it means the castle. `page` is the page of the book it's on, for a
 * spelling with two readings that means one of them there (моря on Plural nouns is "seas"). A word the list doesn't have
 * is left plain, and so are an ending (-ами) and a prefix (при-).
 */
export function markStress(text: string, page?: string): string {
  const here = page ? PAGES[page] : undefined;
  let out = text;
  for (const { marked, find } of PHRASES) out = out.replace(find, (_, before: string, said: string) => before + withMarks(said, marked));
  return out.replace(WORD, (raw, at: number, all: string) => {
    if (raw.includes(ACUTE)) return raw;
    const [before, after] = [all.slice(0, at).replace(/\*+$/, ''), all.slice(at + raw.length).replace(/^\*+/, '')];
    if (before.endsWith('-') || after.startsWith('-')) return raw;
    const word = raw.replace(/\*/g, '').toLowerCase();
    if (!needsStress(word)) return raw;
    const marked = here?.get(word) ?? WORDS.get(word);
    return marked ? withMarks(raw, marked) : raw;
  });
}

/** The grammar book's text as its page shows it: with its stress marked in Russian, and as it is in every other language. */
export const shownStress = (language: Language, text: string, page?: string): string => (language === 'ru' ? markStress(text, page) : text);

/** Text with its marks (`shown`), cut where `pieces` (the same text without them) are: a glossed sentence's words. The pieces themselves when they don't spell it. */
export function cutStressed(shown: string, pieces: readonly string[]): string[] {
  if (unstressed(shown) !== pieces.join('')) return [...pieces];
  let at = 0;
  return pieces.map((piece) => {
    let out = '';
    for (let n = 0; n < piece.length || shown[at] === ACUTE; at++) {
      out += shown[at];
      if (shown[at] !== ACUTE) n++;
    }
    return out;
  });
}
