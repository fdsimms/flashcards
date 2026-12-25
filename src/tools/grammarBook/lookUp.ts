import { grammarPointForForms } from '../../core/grammar';
import { foldYo, unaccented } from '../../core/letters';
import { searchPlace, searchQuery, searchRank } from '../../core/searchRank';
import type { Language } from '../../reader/api';
import { CASE_LANGUAGES, type Governor } from '../cases';
import { englishPerson } from '../personLabels';
import { bookPages, grammarBook, type BookPage } from './book';
import { countedNamed, classifierNamed, type ClassifierRow, type CountedNoun } from './counted';
import { smallWord } from './smallWords';
import type { CaseGuide, EnglishWays, SmallWord } from './types';
import type { BookWord } from './yourWords';

/**
 * Looking up a form met somewhere: "okna" says which cases it can be, "-ach" what the ending means on the learner's own
 * words, "bez" the case it takes, and anything else finds the pages it's on. In a language with no endings it's a small
 * word, whose uses go by where it sits (แล้ว), a noun or its classifier (รถ, ตัว), or the English for something with more
 * than one way to say it ("can"). Read from the notes and the book, so it works offline. It says every reading a form can
 * have and never picks one: which it is depends on the sentence.
 */

/** One thing a form or an ending can be: "Genitive plural", what that's for, and the page about it. */
export interface Reading {
  key: string;
  name: string;
  use?: string;
  after?: string;
  page?: string;
  /** The form with its ё, where it was typed with е (вёсны, for "весны"). */
  dotted?: string;
}

export interface LookUp {
  /** Prepositions and verbs that are the word looked up, with the case each takes. */
  governors: Governor[];
  /** The words of the deck it's a form of, each with what it can be there. */
  words: { word: BookWord; readings: Reading[] }[];
  /** A line about ё, where what was typed with е is a form that has one, as most Russian texts print it. Marked up as an explanation is. */
  yo?: string;
  /** An ending's readings, the commonest first, each with a few of the words it's on. */
  endings: { reading: Reading; samples: string[]; count: number }[];
  /** The small word it is, with everything that word does. */
  small?: SmallWord;
  /** The ways to say it, for an English word with more than one. */
  ways?: EnglishWays;
  /** The nouns of the deck it is, by the word or its meaning, each with what counts it. */
  nouns: CountedNoun[];
  /** The classifier it is, with the learner's nouns it counts. */
  classifier?: ClassifierRow;
  pages: BookPage[];
}

/** How many of the words with an ending are shown for each thing it can be. */
const SAMPLES = 3;
/** Readings of one ending past this say less than they add: "-a" is in almost every table. */
const MAX_ENDINGS = 6;
const MAX_WORDS = 4;
const MAX_PAGES = 8;

/** A hyphen or a dash before letters asks about an ending. */
export const isEnding = (typed: string): boolean => /^\s*[-–—]\s*\p{L}/u.test(typed);

const capital = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/** An adjective's Forms labels in words: the masculine line is the neuter's too, except where the neuter has its own. */
const ADJECTIVE_LABELS: Readonly<Record<string, string>> = {
  'masculine animate': 'masculine, for a person or an animal',
  'virile plural': 'plural, for a group with a man in it',
  'plural animate': 'plural, for people or animals',
};
const OWN_NEUTER: ReadonlySet<string> = new Set(['nominative', 'accusative']);

/** What a Forms key says, in words: "Genitive plural", "Past: he". */
export function readingOf(language: Language, key: string): Reading {
  const [group, label = ''] = key.split(' · ');
  const guide: CaseGuide | undefined = grammarBook(language)?.cases.find((c) => c.case === group);
  const page = guide ? (label === 'plural' && guide.pluralPage) || guide.page : grammarPointForForms(language, group)?.id;
  const person = englishPerson(language, label);
  const inWords = ADJECTIVE_LABELS[label] ?? (label === 'masculine' && !OWN_NEUTER.has(group) ? 'masculine or neuter' : label);
  const name = guide ? `${capital(group)} ${inWords}`.trim() : `${capital(group)}${label ? `: ${person ?? label}` : ''}`;
  return { key, name, ...(guide ? { use: guide.use } : {}), ...(guide?.after ? { after: guide.after } : {}), ...(page ? { page } : {}) };
}

/** As compared: without the stress mark the book draws over a Russian vowel, which a copied word brings along. */
const fold = (s: string) => s.toLocaleLowerCase().normalize('NFC').replace(/\u0301/g, '').replace(/\s+/g, ' ').trim();

/** Whether a form is spelled this way. A ё may be typed as the е most texts print, so "весны" is вёсны too, but "вёсны" is never весны. */
const spelled = (answer: string, form: string): boolean => { const a = fold(answer); return a === form || foldYo(a) === form; };

/** The keys of a word's forms that are `form`, exactly. */
const keysOf = (w: BookWord, form: string): string[] => [...w.forms].flatMap(([key, answers]) => (answers.some((a) => spelled(a, form)) ? [key] : []));

/** The words with a form spelled this way; with its accents aside ("corek" for córek) where none is spelled exactly so. */
function formsNamed(words: readonly BookWord[], form: string): { word: BookWord; keys: string[] }[] {
  const exact = words.map((word) => ({ word, keys: keysOf(word, form) })).filter((w) => w.keys.length);
  if (exact.length) return exact;
  const loose = unaccented(form);
  return words
    .map((word) => ({ word, keys: [...word.forms].flatMap(([key, answers]) => (answers.some((a) => unaccented(fold(a)) === loose) ? [key] : [])) }))
    .filter((w) => w.keys.length);
}

/** Whether `form` ends this way because of how it changed: not the word itself, nor one that only lost letters (kobiet, of kobieta). */
const changedInto = (word: string, form: string, ending: string): boolean => {
  const [w, f] = [fold(word), fold(form)];
  return f.endsWith(ending) && f.length > ending.length && f !== w && !w.startsWith(f);
};

function endingsOf(words: readonly BookWord[], language: Language, ending: string): LookUp['endings'] {
  const found = new Map<string, string[]>();
  for (const w of words) {
    // An adjective's forms go by its noun, so one line of them says the same case once for each gender: nouns and verbs say it better.
    if (w.kind === 'adjective') continue;
    for (const [key, answers] of w.forms) {
      const form = answers.find((a) => changedInto(w.word, a, ending));
      if (form) found.set(key, [...(found.get(key) ?? []), form]);
    }
  }
  return [...found]
    .map(([key, forms]) => ({ reading: readingOf(language, key), samples: [...new Set(forms)].slice(0, SAMPLES), count: forms.length }))
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_ENDINGS);
}

/** The prepositions and verbs named by what was typed: as said ("dzwonić do"), as the deck has the word, or any form of the verb. */
function governorsNamed(language: Language, typed: string, headwords: readonly string[]): Governor[] {
  const words = new Set([typed, ...headwords.map(fold)]);
  const all = CASE_LANGUAGES[language]?.governors ?? [];
  const named = all.filter((g) => words.has(fold(g.word)) || (g.entry ? words.has(fold(g.entry)) : false) || words.has(fold(g.word).replace(/ się$/, '')));
  return named.length ? named : all.filter((g) => unaccented(fold(g.word)) === unaccented(typed));
}

/** The book's pages about what was typed: a word they teach first (`keywords`), then by name and note. */
export function pagesNamed(language: Language, typed: string): BookPage[] {
  const book = grammarBook(language);
  const q = fold(typed);
  if (!book || !q) return [];
  const query = searchQuery(typed);
  const ranked = bookPages(language).flatMap((page) => {
    const taught = book.keywords[page.id]?.some((k) => k === q || unaccented(k) === unaccented(q));
    // A letter or two is in every name: only a word a page teaches is worth a place for it.
    const rank = taught ? -1 : q.length > 2 ? searchRank([searchPlace(page.name), searchPlace(page.note)], query) : undefined;
    return rank === undefined ? [] : [{ page, rank }];
  });
  return ranked.sort((a, b) => a.rank - b.rank).slice(0, MAX_PAGES).map((r) => r.page);
}

function yoLine(typed: string, readings: readonly Reading[]): Pick<LookUp, 'yo'> {
  const dotted = readings.find((r) => r.dotted)?.dotted;
  if (!dotted) return {};
  return { yo: `Most Russian texts leave the dots off ё, so ${readings.every((r) => r.dotted) ? `this is **${dotted}**` : `**${typed}** can also be **${dotted}**`}.` };
}

/**
 * What the book and the learner's words say about what was typed: `words` are the ones with forms (`bookWords`), `counted`
 * the ones with a classifier (`countedNouns`). Everything empty for nothing typed.
 */
export function lookUp(language: Language, words: readonly BookWord[], counted: readonly CountedNoun[], typed: string): LookUp {
  const none: LookUp = { governors: [], words: [], endings: [], nouns: [], pages: [] };
  if (isEnding(typed)) return { ...none, endings: endingsOf(words, language, fold(typed.replace(/^\s*[-–—]\s*/, ''))) };
  const q = fold(typed);
  if (!q) return none;
  const found = formsNamed(words, q);
  const small = smallWord(language, q);
  const ways = grammarBook(language)?.ways?.find((w) => w.says.includes(q));
  const classifier = classifierNamed(counted, q);
  const readings = found.map(({ word, keys }) => keys.map((key): Reading => {
    const answers = (word.forms.get(key) ?? []).map(fold);
    const dotted = answers.includes(q) ? undefined : answers.find((a) => foldYo(a) === q);
    return { ...readingOf(language, key), ...(dotted ? { dotted } : {}) };
  }));
  return {
    ...(small ? { small } : {}),
    ...(ways ? { ways } : {}),
    ...(classifier ? { classifier } : {}),
    ...yoLine(q, readings.flat()),
    nouns: countedNamed(counted, typed).slice(0, MAX_WORDS),
    governors: governorsNamed(language, q, found.filter((w) => w.word.kind === 'verb').map((w) => w.word.word)),
    words: found
      .map(({ word }, i) => ({ word, readings: readings[i] }))
      // The word itself first (typed as the dictionary has it), then ones being studied.
      .sort((a, b) => Number(spelled(b.word.word, q)) - Number(spelled(a.word.word, q)) || Number(b.word.studied) - Number(a.word.studied))
      .slice(0, MAX_WORDS),
    endings: [],
    pages: pagesNamed(language, typed),
  };
}

export const foundNothing = (r: LookUp): boolean => !r.governors.length && !r.words.length && !r.endings.length && !r.small && !r.ways && !r.nouns.length && !r.classifier && !r.pages.length;
