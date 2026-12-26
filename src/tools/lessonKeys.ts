import type { WordForm } from '../core/forms';

/**
 * What a lesson on forms is on (verbTeaching.ts): its "tense". A verb's is a whole tense ("present"). A noun's is one case in
 * one number, by its whole Forms key ("genitive · plural"), since a case's singular is taught before its plural (the owner's
 * choice, 26 December 2026, over both numbers together). A phrase's is a rung of the articles and adjectives drill
 * ("phrases definite"), taught a case at a time. A Norwegian or a Japanese adjective's own forms are a rung too ("adjectives
 * negative"), taught a kind of adjective at a time (adjectiveRows.ts).
 */

/** A noun's lesson on a case: `genitive · plural`. */
export const sg = (kase: string): string => `${kase} · singular`;
export const pl = (kase: string): string => `${kase} · plural`;
export const isCaseForm = (tense: string): boolean => tense.includes(' · ');

const PHRASES = 'phrases ';
/** The lessons of a rung of the articles and adjectives drill (adjectiveDrills.ts): one for each case. */
export const phraseTense = (rung: string): string => PHRASES + rung;
export const isPhrases = (tense: string): boolean => tense.startsWith(PHRASES);
export const rungOf = (tense: string): string => tense.slice(tense.indexOf(' ') + 1);

const ADJECTIVES = 'adjectives ';
/** The lessons on an adjective's own forms on a rung of the same drill: one for each kind of adjective. */
export const adjectiveTense = (rung: string): string => ADJECTIVES + rung;
export const isAdjectives = (tense: string): boolean => tense.startsWith(ADJECTIVES) && !isCaseForm(tense);

/** The Forms key a phrase lesson's case is colored and named by: "genitive · plural" on the plural's rung. */
export const phraseCase = (tense: string, kase: string): string => (rungOf(tense) === 'plural' ? pl(kase) : sg(kase));

/** Whether a Forms line is one a lesson is on. An adjective's are found by `adjectiveLines` (adjectiveRows.ts). */
export const inLesson = (form: Pick<WordForm, 'key' | 'group'>, tense: string): boolean => form.group === tense || form.key === tense;

/** The Forms key of a line in a lesson, by the label its table has. A noun's table has one form, its label the key itself. */
export const lineKey = (tense: string, label: string): string => (isCaseForm(tense) || isPhrases(tense) ? tense : `${tense} · ${label}`);

/** Verbs, or nouns with their articles and adjectives: each has one new lesson a day (tableHolds.ts). */
export type LessonKind = 'verb' | 'noun';
/** The study day a new lesson of each kind was last practiced or put off. */
export type LessonDays = Readonly<Partial<Record<LessonKind, string>>>;
export const lessonKind = (tense: string): LessonKind => (isCaseForm(tense) || isPhrases(tense) || isAdjectives(tense) ? 'noun' : 'verb');
/** The kind of a lesson by its place in the list of ones practiced (`groupKey`, `language|tense|group`). */
export const keyKind = (key: string): LessonKind => lessonKind(key.split('|')[1] ?? '');
