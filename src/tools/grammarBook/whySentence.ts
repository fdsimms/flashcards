import type { CaseName } from './types';

/**
 * What "Why this form?" (why.ts) reads from the sentence around a tapped word, and what a language says of its own
 * (`WhyWords`): shared by Polish (why.ts) and Russian (whyRussian.ts).
 */

/** The word as tapped and the sentence's words in order, punctuation among them. */
export interface TappedForm {
  form: { id: string; helper?: string | null };
  word: string;
  sentence: readonly string[];
  /** Where the word is among `sentence`: a word can be in one twice. */
  at: number;
}

/** A reason in a line, marked up as an explanation is, and the page about it. */
export interface Reason { reason: string; page: string }

export interface WhyWords {
  /** The reasons a sentence gives that the server's helper doesn't cover, with the page about each. */
  reason: (name: CaseName, t: TappedForm) => Reason | undefined;
  /** What each case says after a preposition that takes two: the choice is the meaning, so the reason says which was meant. */
  twoCases: Readonly<Record<string, Partial<Record<CaseName, string>>>>;
  /** The longer spelling a preposition takes before some words, and the plain one. */
  long: Readonly<Record<string, string>>;
}

export const lower = (s: string) => s.toLocaleLowerCase('pl').trim();
const isWord = (s: string) => /\p{L}|\p{N}/u.test(s);
export const quoted = (s: string) => `**${s.charAt(0).toLocaleUpperCase('pl')}${s.slice(1).toLocaleLowerCase('pl')}**`;

/** The words on one side of the tapped one, nearest first, as far as the clause goes (a comma or a full stop). */
function beside(t: TappedForm, step: 1 | -1): string[] {
  const out: string[] = [];
  for (let i = t.at + step; i >= 0 && i < t.sentence.length; i += step) {
    const s = t.sentence[i];
    if (!isWord(s)) { if (/[.,;:!?…"„”()«»]/.test(s)) break; continue; }
    // A piece can hold more than one word ("nie ma", a phrase in the deck).
    const words = lower(s).split(/\s+/);
    out.push(...(step < 0 ? words.reverse() : words));
  }
  return out;
}
/** The words before the tapped one, nearest first, back to the clause's start. */
export const before = (t: TappedForm): string[] => beside(t, -1);
/** The words after it, on to the clause's end. */
export const after = (t: TappedForm): string[] => beside(t, 1);

/** How a number written in digits leaves the noun after it, in Polish and Russian: 5 and up, or one ending in 2, 3 or 4 that isn't 12 to 14. */
export function digitsTake(digits: string): 'many' | 'few' | undefined {
  if (!/^\d+$/.test(digits)) return undefined;
  const n = Number(digits);
  const few = n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14);
  return few ? 'few' : n >= 5 ? 'many' : undefined;
}
