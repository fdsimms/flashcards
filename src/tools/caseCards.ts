import type { Language } from '../reader/api';
import { TENSE_KEEP_VERBS, TENSE_MIN_VERBS, tenseVerbCount, type TenseVerb } from './tenseCards';

/**
 * Case cards: one skill card per case of a language whose nouns decline (Polish, Russian, Greek), whose drill asks
 * `TENSE_QUESTIONS` forms of nouns the learner knows, typed, each in the singular or the plural. They are tense cards
 * in all but name: a Forms line of a noun is `genitive · singular: domu` as a verb's is `present · yo: tengo`, so the
 * same questions (`tenseQuestions`), checking and rating ask them. A language's cases come one at a time, in the order
 * they're usually learned (`CASE_LADDERS`), each once the one before has settled. The nominative singular is the word
 * itself and is never asked (`verbQuestions`), so the nominative's card asks the plural. German has none: its articles
 * and adjective endings carry the case, and their own drill asks those.
 */

export const CASE_STEP_PREFIX = 'case-';

/** Each language's cases, in the order they're learned: groups its nouns' Forms lines have (server/mcp forms.py). */
export const CASE_LADDERS: Partial<Record<Language, readonly string[]>> = {
  pl: ['accusative', 'genitive', 'locative', 'instrumental', 'dative', 'nominative', 'vocative'],
  ru: ['accusative', 'genitive', 'prepositional', 'instrumental', 'dative', 'nominative'],
  el: ['genitive', 'accusative', 'nominative', 'vocative'],
};

/** How a case is named on its card: "Genitive", and "Nominative plural", since that card asks only the plural. */
export const caseTitle = (kase: string): string => `${kase.charAt(0).toUpperCase()}${kase.slice(1)}${kase === 'nominative' ? ' plural' : ''}`;

export const caseStepId = (language: Language, kase: string): string => `${CASE_STEP_PREFIX}${language}-${kase}`;

/** What a case card asks on Anki on the computer, where there's no drill. */
export const caseSelfCheck = (kase: string): string => kase === 'nominative'
  ? 'Say the plural of three nouns from your deck, then check them.'
  : `Say three nouns from your deck in the ${kase}, singular and plural, then check them.`;

/** What a case card waits for, said for a person ("2 more nouns"), or undefined when it has enough. `running`: released already. */
export function caseMissing(language: Language, kase: string, nouns: readonly TenseVerb[], running: boolean): string | undefined {
  const have = tenseVerbCount(language, kase, nouns);
  if (have >= (running ? TENSE_KEEP_VERBS : TENSE_MIN_VERBS)) return undefined;
  const more = TENSE_MIN_VERBS - have;
  return `${more} more ${more === 1 ? 'noun' : 'nouns'} with the ${kase} filled in`;
}
