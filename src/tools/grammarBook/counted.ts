import { isOmnilanguage, speechLangFor, thaiCountingWords } from '../../core/cards';
import { headword } from '../../core/forms';
import { htmlToText } from '../../core/html';
import { SKILL_TAG } from '../../core/skillTag';
import { THAI_COUNTING_WORDS } from '../../core/thaiCounting';
import type { Note } from '../../core/types';
import type { Language } from '../../reader/api';
import { englishNounOf, type EnglishNoun } from '../englishNouns';
import { pluralOf } from '../englishVerbs';
import { firstSense } from '../frames';

/**
 * The learner's Thai nouns with what counts them, read from each note's Classifier field: the classifier page puts a
 * number, กี่, นี้ and ไหน around a noun of theirs, and lists every classifier with the nouns it counts. Shown only:
 * nothing here grades or writes a card.
 */

export interface CountedNoun {
  noteId: string;
  word: string;
  meaning: string;
  /** Being studied, or only in the deck. */
  studied: boolean;
  /** What counts it, the usual one first (a drink goes by the glass or the bottle). */
  classifiers: readonly string[];
  /** How the noun behaves in English, where its note says (`en::count`). */
  english?: EnglishNoun;
}

const plain = (html: string | undefined) => htmlToText(html ?? '').replace(/\s+/g, ' ').trim();

/** A language's nouns with a classifier, the ones being studied first, then in the deck's order. None in any language but Thai, whose word order the page is about. */
export function countedNouns(notes: Iterable<Note>, studied: ReadonlySet<string>, language: Language): CountedNoun[] {
  if (language !== 'th') return [];
  const out: CountedNoun[] = [];
  for (const note of notes) {
    if (!note.fields.Classifier || !isOmnilanguage(note) || note.tags.includes(SKILL_TAG) || speechLangFor(note)?.split('-')[0] !== language) continue;
    const word = headword(note);
    const classifiers = [...new Set(thaiCountingWords(word, plain(note.fields.Classifier)))];
    const english = englishNounOf(note.tags);
    if (word && classifiers.length) out.push({ noteId: note.id, word, meaning: plain(note.fields.Meaning), studied: studied.has(note.id), classifiers, ...(english ? { english } : {}) });
  }
  return [...out.filter((n) => n.studied), ...out.filter((n) => !n.studied)];
}

/** The nouns to pick from, one of each classifier in turn: a deck's first dozen nouns are often all people, counted with คน. */
export function mixedNouns(nouns: readonly CountedNoun[]): CountedNoun[] {
  const by = new Map<string, CountedNoun[]>();
  for (const n of nouns) by.set(n.classifiers[0], [...(by.get(n.classifiers[0]) ?? []), n]);
  const groups = [...by.values()].sort((a, b) => b.length - a.length);
  const out: CountedNoun[] = [];
  for (let i = 0; out.length < nouns.length; i++) for (const g of groups) if (g[i]) out.push(g[i]);
  return out;
}

/** What's said about a noun, each with its own word order. */
export type CountedForm = 'two' | 'many' | 'this' | 'which';
export const COUNTED_FORMS: readonly { value: CountedForm; label: string }[] = [
  { value: 'two', label: 'Two' }, { value: 'many', label: 'How many' }, { value: 'this', label: 'This' }, { value: 'which', label: 'Which' },
];

/** A piece of what's said, with what it is. */
export interface CountedPart { text: string; is: 'noun' | 'classifier' | 'two' | 'how many' | 'this' | 'which' }

/**
 * A noun with its classifier: หมาสองตัว, หมากี่ตัว, หมาตัวนี้, หมาตัวไหน. A word that counts itself (ห้อง) is said once, so
 * its piece is the classifier and there's no noun.
 */
export function countedParts(word: string, classifier: string, form: CountedForm): CountedPart[] {
  const noun: CountedPart[] = word === classifier ? [] : [{ text: word, is: 'noun' }];
  const cls: CountedPart = { text: classifier, is: 'classifier' };
  switch (form) {
    case 'two': return [...noun, { text: 'สอง', is: 'two' }, cls];
    case 'many': return [...noun, { text: 'กี่', is: 'how many' }, cls];
    case 'this': return [...noun, cls, { text: 'นี้', is: 'this' }];
    case 'which': return [...noun, cls, { text: 'ไหน', is: 'which' }];
  }
}

export const countedText = (word: string, classifier: string, form: CountedForm): string => countedParts(word, classifier, form).map((p) => p.text).join('');

/** A meaning's senses without what's in brackets, a list's numbers or a leading "a", "the" or "to": "1. a dog (animal); hound 2. cad" is dog, hound and cad. */
const senses = (meaning: string): string[] => meaning
  .toLocaleLowerCase()
  .replace(/\([^)]*\)/g, ' ')
  .split(/[,;/]|(?:^|\s)\d+[.)]\s/)
  .map((s) => s.trim().replace(/^(a|an|the|to)\s+/, '').replace(/\s+/g, ' '))
  .filter(Boolean);

/**
 * What a form means, from the noun's first meaning: "two dogs", "which dog?". Two and How many are left to the labels
 * under the words where nothing says English counts the noun (its note's `en::count`, or คน, which only counts people),
 * so "two rices" never shows.
 */
export function countedEnglish(noun: Pick<CountedNoun, 'meaning' | 'english' | 'classifiers'>, form: CountedForm): string | undefined {
  const [one] = senses(firstSense(noun.meaning));
  if (!one || noun.english === 'plural' || noun.english === 'name') return undefined;
  if ((form === 'two' || form === 'many') && noun.english !== 'count' && !noun.classifiers.includes('คน')) return undefined;
  switch (form) {
    case 'two': return `two ${pluralOf(one)}`;
    case 'many': return `how many ${pluralOf(one)}?`;
    case 'this': return `this ${one}`;
    case 'which': return `which ${one}?`;
  }
}

/** One classifier with what it counts and the learner's nouns that go by it. */
export interface ClassifierRow {
  classifier: string;
  roman?: string;
  /** Completes "<classifier> counts ...": undefined for one the app has no line about. */
  counts?: string;
  nouns: readonly CountedNoun[];
}

/** Each classifier of the learner's nouns, the one counting the most of them first. */
export function classifierRows(nouns: readonly CountedNoun[]): ClassifierRow[] {
  const by = new Map<string, CountedNoun[]>();
  for (const n of nouns) for (const c of n.classifiers) by.set(c, [...(by.get(c) ?? []), n]);
  return [...by]
    .map(([classifier, counted]) => rowOf(classifier, counted))
    .sort((a, b) => b.nouns.length - a.nouns.length);
}

/** The classifiers the app describes that count none of the learner's nouns. */
export const otherClassifiers = (rows: readonly ClassifierRow[]): ClassifierRow[] => Object.keys(THAI_COUNTING_WORDS).filter((c) => !rows.some((r) => r.classifier === c)).map((c) => rowOf(c, []));

/** The page about classifiers, which these are shown on. */
export const CLASSIFIER_PAGE = 'th.classifiers';

const rowOf = (classifier: string, nouns: readonly CountedNoun[]): ClassifierRow => {
  const known = THAI_COUNTING_WORDS[classifier];
  return { classifier, ...(known ? { roman: known.roman, counts: known.counts } : {}), nouns };
};

/** The classifier a word is: one the app describes, or one that counts a noun of the learner's. */
export function classifierNamed(nouns: readonly CountedNoun[], word: string): ClassifierRow | undefined {
  const counted = nouns.filter((n) => n.classifiers.includes(word));
  return counted.length || THAI_COUNTING_WORDS[word] ? rowOf(word, counted) : undefined;
}

/** The nouns typed, as the deck has the word or by one of its meanings. */
export function countedNamed(nouns: readonly CountedNoun[], typed: string): CountedNoun[] {
  const q = typed.trim().toLocaleLowerCase();
  const exact = nouns.filter((n) => n.word === q);
  return exact.length ? exact : nouns.filter((n) => senses(n.meaning).includes(q));
}
