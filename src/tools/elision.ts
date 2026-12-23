import type { Language } from '../reader/api';

/**
 * A pattern's words before the slot, spelled for the word that follows them: some short words change before some sounds,
 * and a pattern is written with the plain one. Every place that puts a word after a pattern's own goes through here.
 *
 * - French le, la and de drop their vowel before a vowel or a mute h (l'ananas, l'heure; "Je viens d'arriver"). An
 *   aspirated h (le héros) is rare in a deck's food and places, and isn't told apart.
 * - Polish z and w take an e before consonants that are hard to say after them: ze before s, z, sz, rz and the like with
 *   another consonant, and before ws and wz (ze sprzedawcą, ze Szwecji, ze wsi); we before w or f with another
 *   consonant (we Francji, we Wrocławiu). The few said so by habit alone (we Lwowie) aren't.
 */
export function beforeWord(language: Language, before: string, word: string): string {
  if (language === 'fr' && /(?:^|\s)[ld][ea] $/i.test(before) && /^[aeiouyhàâæéèêëîïôœùûü]/i.test(word)) return before.replace(/([lLdD])[ea] $/, "$1'");
  if (language === 'pl' && /(?:^|\s)z $/i.test(before) && takesZe(word)) return before.replace(/(z) $/i, '$1e ');
  if (language === 'pl' && /(?:^|\s)w $/i.test(before) && /^[wf][^aeiouyąęó]/i.test(word)) return before.replace(/(w) $/i, '$1e ');
  return before;
}

/** Whether z is said ze before a Polish word: sz and rz are one sound, so szef and rzeka don't, and szkoła does. */
function takesZe(word: string): boolean {
  if (/^w[sz]/i.test(word)) return true;
  const sound = /^(?:sz|rz|[sśzźż])/i.exec(word)?.[0];
  return !!sound && word.length > sound.length && !/^[aeiouyąęó]/i.test(word.slice(sound.length));
}
