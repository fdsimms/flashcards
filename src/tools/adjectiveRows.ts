import type { WordForm } from '../core/forms';
import type { Language } from '../reader/api';
import { taughtName } from './formAsk';
import { adjectiveTense, isAdjectives, rungOf } from './lessonKeys';

/**
 * The tables of the lessons on an adjective's own forms: Norwegian's with en, et and more than one, and Japanese's on each of
 * its three cards. A row is one form to learn, whichever Forms line a kind of adjective has it on: "if" is 高ければ but 静かなら. The
 * kinds are in `<language>/adjectiveGroups.ts`, and the lessons go on as a verb's do (verbGroups.ts), each adjective on
 * its own (the owner's choice from mocks, 26 December 2026, over whole phrases with a noun).
 */
export interface AdjectiveRow {
  /** What its cells are kept by, and what a wrong answer's form is called. */
  label: string;
  head: string;
  /** The head is a phrase of the language ("en bil"), and this is its English. */
  english?: string;
  /** The Forms lines the form can be on. None for the adjective as the dictionary has it, which is shown and never asked. */
  keys: readonly string[];
}

const plain = (label: string, ...keys: string[]): AdjectiveRow => ({ label, head: label, keys });

const ROWS: Partial<Record<Language, Readonly<Record<string, readonly AdjectiveRow[]>>>> = {
  nb: {
    indefinite: [
      { label: 'en bil', head: 'en bil', english: 'a car', keys: [] },
      { label: 'et hus', head: 'et hus', english: 'a house', keys: ['indefinite · neuter'] },
      { label: 'to biler', head: 'to biler', english: 'two cars', keys: ['indefinite · plural'] },
    ],
  },
  ja: {
    negative: [plain('negative', 'negative · plain'), plain('past', 'past · plain'), plain('negative past', 'negative · plain past')],
    polite: [plain('past', 'polite · past'), plain('negative', 'polite · negative'), plain('past negative', 'polite · past negative')],
    linking: [plain('て form', 'te-form · plain'), plain('adverb', 'adverb · plain'), plain('before a noun', 'before a noun · plain'), plain('if', 'conditional · ば', 'conditional · なら')],
  },
};

/** Every rung's rows by its lessons' "tense". A rung with lessons of this sort is one language's, so its name is enough. */
const BY_TENSE = new Map(Object.values(ROWS).flatMap((rungs) => Object.entries(rungs).map(([rung, rows]) => [adjectiveTense(rung), rows] as const)));
export const adjectiveRows = (tense: string): readonly AdjectiveRow[] => BY_TENSE.get(tense) ?? [];

/**
 * What a Japanese row's form is called where it's asked by itself: "plain negative", "polite past". A row's own label counts
 * on its lesson's table for the rest ("past" among the polite ones), and under the lesson's name ("Negative and past") read
 * as what to type. Undefined for a row headed by a phrase (Norwegian's), which is asked by it.
 */
export function formAsked(language: Language, tense: string, label: string): string | undefined {
  const row = adjectiveRows(tense).find((r) => r.label === label);
  if (language !== 'ja' || !row) return undefined;
  // "if" is ば for one kind and なら for another, so it keeps the name that covers both.
  if (row.keys.length !== 1) return row.label;
  const [group, plainness] = row.keys[0].split(' · ');
  return taughtName(language, group, plainness);
}

/** The Forms lines a Japanese card asks. */
export const adjectiveKeys = (rung: string): string[] => adjectiveRows(adjectiveTense(rung)).flatMap((row) => row.keys);

/** The lessons a card's adjectives are taught in, a kind at a time. Norwegian's two cards share theirs: "the big ..." is a lesson after them. */
export const kindsOf = (language: Language, rung: string): string => adjectiveTense(language === 'nb' ? 'indefinite' : rung);

/** The lesson and the row a Forms line of an adjective's is in: undefined for one no lesson is on. */
export function adjectiveLine(language: Language, key: string): { tense: string; label: string } | undefined {
  for (const [rung, rows] of Object.entries(ROWS[language] ?? {})) {
    const row = rows.find((r) => r.keys.includes(key));
    if (row) return { tense: adjectiveTense(rung), label: row.label };
  }
  return undefined;
}

/** The lesson a Forms line of an adjective's is offered under in Practice forms: its own, or the one on the others of its group (高いです, with the polite ones). */
export const adjectiveLesson = (language: Language, { key, group }: Pick<WordForm, 'key' | 'group'>): string | undefined =>
  adjectiveLine(language, key)?.tense
    ?? Object.entries(ROWS[language] ?? {}).flatMap(([rung, rows]) => (rows.some((r) => r.keys.some((k) => k.startsWith(`${group} · `))) ? [adjectiveTense(rung)] : []))[0];

/** A row headed by a phrase ("et hus") takes its form with the noun typed too: "et stort hus". */
const phraseOf = (tense: string, label: string): string | undefined => adjectiveRows(tense).find((r) => r.label === label && r.english)?.head;
export const withNoun = (tense: string, label: string, forms: readonly string[]): string[] => {
  const phrase = phraseOf(tense, label);
  return phrase ? forms.map((form) => phrase.replace(' ', ` ${form} `)) : [];
};
export function withoutNoun(tense: string, label: string, typed: string): string {
  const [before, noun] = phraseOf(tense, label)?.split(' ') ?? [];
  return noun && typed.startsWith(`${before} `) && typed.endsWith(` ${noun}`) ? typed.slice(before.length + 1, -noun.length - 1).trim() || typed : typed;
}

type Line = Pick<WordForm, 'key' | 'group' | 'label' | 'answers'>;

/**
 * An adjective's Forms lines as its lesson's rows, each by "adjectives negative · past", so a kind is told as a verb's group is.
 * Any other tense's lines are its own. An い adjective has no line for before a noun, where it's the word itself: that's read
 * off 高いです, which has its reading in kana too.
 */
export function lessonLines(tense: string, forms: readonly Line[]): readonly Line[] {
  if (!isAdjectives(tense)) return forms;
  const answers = (keys: readonly string[]) => forms.find((f) => keys.includes(f.key))?.answers;
  return adjectiveRows(tense).flatMap(({ label, keys }) => {
    const said = answers(keys) ?? (keys.includes(BEFORE_NOUN) && answers([I_ONLY]) ? answers(['polite · present'])?.map((a) => a.replace(/です$/, '')) : undefined);
    return said?.length ? [{ key: `${tense} · ${label}`, group: tense, label, answers: said }] : [];
  });
}
const BEFORE_NOUN = 'before a noun · plain';
/** A line only an い adjective has. */
const I_ONLY = 'conditional · ば';

/** Taught by the grammar point on it (ja.adjective_noun), so a sentence that asks for it waits for no lesson. */
export const isBeforeNoun = (key: string): boolean => key === BEFORE_NOUN;

/** What a rung's lessons are headed: "Negative and past: い adjectives". */
const TITLES: Readonly<Record<string, string>> = {
  indefinite: 'Adjectives with en, ei and et',
  negative: 'Negative and past',
  polite: 'Polite',
  linking: 'て form and adverb',
};
export const adjectivesTitle = (tense: string): string => TITLES[rungOf(tense)] ?? 'Adjectives';
