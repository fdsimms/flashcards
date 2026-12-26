import { adjectiveTense, phraseTense } from '../lessonKeys';
import { cut, model, ways, type TenseGroups } from '../verbRules';
import { DEFINITE, DEFINITE_GROUP } from './definitePhrases';
import { single } from './verbGroups';

/**
 * Norwegian's kinds of adjective (adjectiveRows.ts), by what they add with an et word and with more than one. Which one an
 * adjective is of is told by its own forms: norsk adds no -t, but fersk does. Liten, and those that never change (bra), are learned
 * on their own. "The big ..." is a lesson after them.
 */

/** No word ends in mm, so the second m a short vowel takes is written only before the -e: ensom, ensomme. */
const plural = (word: string): string => (/[aeiouyæøå]m$/.test(word) ? `${word}me` : `${word}e`);

/** "åpen" without its e, before the -e of more than one: åpn, and gammel is gaml. */
const shortened = (word: string): string | undefined => {
  const end = /[^aeiouyæøå]e([nlr])$/.exec(word)?.[1];
  const stem = end && cut(word, `e${end}`);
  return stem && single(stem) + end;
};

export const NORWEGIAN_ADJECTIVES: TenseGroups = {
  [adjectiveTense('indefinite')]: [
    {
      id: 't', name: 'most adjectives', one: 'an adjective with -t', title: 'Adjectives with en, ei and et',
      rule: 'Add -t with an et word and -e with more than one. A double consonant is written once before -t: trygg, trygt. An m after a vowel is doubled before -e: ensom, ensomme.',
      make: (word) => [[`${single(word)}t`, plural(word)], [`${single(word)}t`, `${word}e`]],
      models: [model('stor', 'big'), model('fin', 'nice'), model('trygg', 'safe')],
    },
    {
      id: '-', name: 'adjectives with no -t', one: 'an adjective with no -t', title: 'Adjectives with no -t',
      rule: 'Adjectives in -ig and most in -sk add nothing with an et word. Neither do a few others, e.g. glad and stolt. With more than one they add -e like the rest.',
      make: (word) => [[word, `${word}e`]],
      models: [model('viktig', 'important'), model('norsk', 'Norwegian'), model('glad', 'happy')],
    },
    {
      id: 'en', name: 'adjectives in -en, -el and -er', one: 'an adjective in -en, -el or -er', title: 'Adjectives in -en, -el and -er',
      rule: 'They lose the e before the -e of more than one: åpen, åpne. A double consonant is written once: gammel, gamle.',
      make: (word) => { const short = shortened(word); return short ? [[`${word}t`, `${short}e`]] : []; },
      models: [model('åpen', 'open'), model('gammel', 'old'), model('vakker', 'beautiful')],
    },
    {
      id: 'tt', name: 'adjectives that end in a vowel', one: 'an adjective that ends in a vowel', title: 'Adjectives that end in a vowel',
      rule: 'Short adjectives that end in a stressed vowel add -tt with an et word: ny, nytt. With more than one they add -e. Blå and grå can stay as they are there: blå or blåe.',
      make: (word) => (/[aeiouyæøå]$/.test(word) ? ways([`${word}tt`, `${word}e`], [`${word}tt`, word]) : []),
      models: [model('ny', 'new'), model('fri', 'free'), model('stri', 'rough')],
    },
  ],
  [phraseTense(DEFINITE)]: [DEFINITE_GROUP],
};
