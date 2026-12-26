import type { Language } from '../../reader/api';
import { phraseTense } from '../lessonKeys';
import type { VerbGroup } from '../verbRules';

/**
 * "The big car" in Norwegian, den store bilen, where the noun keeps its own ending behind den, det or de. One lesson, after the
 * kinds of adjective (adjectiveGroups.ts), practiced with phrases of the deck's words as the lessons on articles are
 * (phraseLessons.ts): "a big car" is given and "the big car" typed.
 */
export const DEFINITE = 'definite';
/** What a phrase is given in, where a language with cases has the nominative. */
export const INDEFINITE = 'indefinite';
export const isDefinite = (language: Language, tense: string): boolean => language === 'nb' && tense === phraseTense(DEFINITE);

export const DEFINITE_TITLE = 'Adjectives: "the big\u00a0..."';
export const DEFINITE_GROUP: VerbGroup = {
  id: DEFINITE, name: 'adjectives', one: '', title: DEFINITE_TITLE, models: [], make: () => [],
  rule: 'Put den, det or de in front, and the noun keeps its own ending too. The adjective always ends in -e.',
};

/** The lesson's table, what the definite adds in brackets. */
export const DEFINITE_ROWS: readonly { head: string; a: string; the: string }[] = [
  { head: 'en', a: 'en stor bil', the: 'den stor[e] bil[en]' },
  { head: 'ei', a: 'ei stor bok', the: 'den stor[e] bok[a]' },
  { head: 'et', a: 'et stort hus', the: 'det stor[e] hus[et]' },
  { head: 'more', a: 'store biler', the: 'de store bil[ene]' },
];
