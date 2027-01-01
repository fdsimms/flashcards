import { headword } from '../../core/forms';
import { genderArticle, genderOf, leadingArticle } from '../../core/gender';
import { htmlToText } from '../../core/html';
import type { Note } from '../../core/types';
import type { Language } from '../../reader/api';
import type { Phrase } from '../phrase';
import { aThing, englishOf, inEnglish, isMany, type PlaceId, PLACES, type Relation, RELATIONS, type SeenId, type ThingId } from './cast';

/**
 * What a Picture card says about its picture, in each language that has one: a word with the article it's said with, and
 * where something is. The sentences are put together here by rule, from the learner's own words and the language's words for
 * on, under and in, so there's nothing to write ahead and nothing to check. A language gets Picture cards by having its rules here. Pure, tested.
 */

/** A word as a picture's sentences need it, kept in the question: as it's said alone, and for a place the form after on, under or in. */
export interface SceneWord { text: string; roman?: string; after?: string }

export interface SceneLanguage {
  /** The words for each place something can be, as a card has them (its Entry). */
  relations: Readonly<Record<Relation, readonly string[]>>;
  /** The word for "is" in these sentences, likewise. */
  is: readonly string[];
  /** Where a sentence would mean something else. */
  not?: Partial<Record<PlaceId, readonly Relation[]>>;
  /** A word can be said of several without changing, as the picture of a pair of shoes needs. */
  plurals: boolean;
  /** A word alone has the article for "the" before it. */
  definite: boolean;
  /** The note's word, or undefined when it can't be put in a sentence, e.g. with no gender to go by. */
  word(note: Note, place: boolean): SceneWord | undefined;
  /** Ways to answer "What's this?" besides the word itself. */
  named(word: SceneWord): string[];
  where(thing: SceneWord, relation: Relation, place: SceneWord): Phrase;
  /** The same without naming the thing, which the question has just done. */
  there(thing: SceneWord, relation: Relation, place: SceneWord): string[];
}

const plain = (html: string | undefined) => htmlToText(html ?? '').replace(/\s+/g, ' ').trim();

const THAI: Readonly<Record<Relation, Phrase>> = { on: { text: 'บน', roman: 'bon' }, under: { text: 'ใต้', roman: 'dtâi' }, in: { text: 'ใน', roman: 'nai' } };

const thai: SceneLanguage = {
  relations: { on: ['บน'], under: ['ใต้'], in: ['ใน'] },
  is: ['อยู่'],
  // บนบ้าน is upstairs, and บนรถ is riding in it.
  not: { house: ['on'], car: ['on'] },
  plurals: true,
  definite: false,
  word(note) {
    const text = headword(note), roman = plain(note.fields.Transliteration);
    return text ? { text, ...(roman ? { roman } : {}) } : undefined;
  },
  named: ({ text }) => [`นี่คือ${text}`, `มันคือ${text}`],
  where(thing, relation, place) {
    const at = THAI[relation], roman = thing.roman && place.roman ? `${thing.roman} yùu ${at.roman} ${place.roman}` : undefined;
    return { text: `${thing.text}อยู่${at.text}${place.text}`, ...(roman ? { roman } : {}) };
  },
  there: (_thing, relation, place) => ['', 'มัน'].map((it) => `${it}อยู่${THAI[relation].text}${place.text}`),
};

/** A Greek feminine's article in the accusative keeps its ν before a vowel and before κ, π, τ, ξ, ψ and the sounds written with two of them. */
const KEEPS_N = /^(?:[αεηιουωάέήίόύώϊϋκπτξψ]|γκ|μπ|ντ)/iu;
const ONE = { m: 'ένας', f: 'μια', n: 'ένα' } as const;

/** A Greek noun after σε or από, with its article: "το κρεβάτι", "την καρέκλα", "τον κήπο". */
function accusative(noun: string, gender: 'm' | 'f' | 'n'): string | undefined {
  if (gender === 'n') return `το ${noun}`;
  if (gender === 'f') return /[αηάή]$/iu.test(noun) ? `${KEEPS_N.test(noun) ? 'την' : 'τη'} ${noun}` : undefined;
  return /[οαηόάή]ς$/iu.test(noun) ? `τον ${noun.slice(0, -1)}` : undefined;
}

const capital = (s: string) => s.charAt(0).toLocaleUpperCase('el') + s.slice(1);
const GREEK: Readonly<Record<Relation, (place: string) => string>> = { on: (place) => `πάνω σ${place}`, under: (place) => `κάτω από ${place}`, in: (place) => `μέσα σ${place}` };

const greek: SceneLanguage = {
  relations: { on: ['πάνω', 'επάνω'], under: ['κάτω'], in: ['μέσα'] },
  is: ['είμαι', 'είναι'],
  plurals: false,
  definite: true,
  word(note, place) {
    const gender = genderOf(plain(note.fields.Gender)), noun = leadingArticle(headword(note))?.rest.trim() ?? headword(note);
    const article = genderArticle('el', gender, noun);
    if (!gender || !article) return undefined;
    const after = place ? accusative(noun, gender) : undefined;
    return place && !after ? undefined : { text: `${article} ${noun}`, ...(after ? { after } : {}) };
  },
  named({ text }) {
    const [article, ...rest] = text.split(' '), noun = rest.join(' ');
    const one = `${ONE[article === 'ο' ? 'm' : article === 'η' ? 'f' : 'n']} ${noun}`;
    return [noun, one, `είναι ${text}`, `είναι ${one}`];
  },
  where: (thing, relation, place) => ({ text: capital(`${thing.text} είναι ${GREEK[relation](place.after!)}.`) }),
  there: (_thing, relation, place) => [`Είναι ${GREEK[relation](place.after!)}.`],
};

export const SCENE_LANGUAGES: Partial<Record<Language, SceneLanguage>> = { th: thai, el: greek };

/** What can be said of a place in `language`. */
export const relationsAt = (language: SceneLanguage, place: PlaceId): Relation[] => RELATIONS.filter((r) => !!PLACES[place].holds[r] && !language.not?.[place]?.includes(r));

/** A word's English: "a cat", "shoes", or "the cat" where it's said with the article. */
export const wordInEnglish = (language: SceneLanguage, id: SeenId): string => (language.definite ? `the ${englishOf(id)}` : aThing(id));

/** What a question asks for, in the language and in English, with the other ways to say it. */
export interface Said { everyday: Phrase; also: Phrase[]; english: string }

export const sayName = (language: SceneLanguage, id: SeenId, word: SceneWord): Said => ({
  everyday: { text: word.text, ...(word.roman ? { roman: word.roman } : {}) },
  also: language.named(word).map((text) => ({ text })),
  english: wordInEnglish(language, id),
});

export const sayWhere = (language: SceneLanguage, thing: ThingId, word: SceneWord, relation: Relation, of: PlaceId, place: SceneWord): Said => ({
  everyday: language.where(word, relation, place),
  also: language.there(word, relation, place).map((text) => ({ text })),
  english: inEnglish(thing, relation, of),
});

/** Whether a thing's word can be in this language's pictures at all. */
export const canSay = (language: SceneLanguage, id: SeenId): boolean => language.plurals || !isMany(id);
