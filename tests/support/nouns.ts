import type { Note } from '../../src/core/types';

/** Nouns and adjectives for the lesson tests, made up here: everyday ones, never a learner's own notes. */

const CASES: Record<string, readonly string[]> = {
  pl: ['nominative', 'accusative', 'genitive', 'locative', 'instrumental', 'dative'],
  el: ['nominative', 'genitive', 'accusative'],
  de: ['nominative', 'accusative', 'dative', 'genitive'],
};

const note = (entry: string, deck: string, tag: string, fields: Record<string, string>): Note =>
  ({ id: entry, type: 'Omnilanguage', deck, tags: [`cat::${tag}`], fields: { Entry: entry, Meaning: `the ${entry}`, ...fields } } as unknown as Note);

/** A noun's note, from its forms in the order of `CASES`: "lampa lampę lampy lampie lampą lampie". Its id is the noun itself. */
export function nounNote(language: 'pl' | 'el' | 'de', gender: 'm' | 'f' | 'n', singular: string, plural: string, deck = 'Deck'): Note {
  const lines = [['singular', singular], ['plural', plural]].flatMap(([number, words]) => words.split(' ').map((form, i) => `${CASES[language][i]} · ${number}: ${form}`));
  return note(singular.split(' ')[0], deck, 'thing', { Gender: gender, Forms: lines.join('<br>') });
}
/** An adjective's note, from its lines as Forms has them. */
export const adjectiveNote = (entry: string, lines: Record<string, string>, deck = 'Deck'): Note =>
  note(entry, deck, 'quality', Object.keys(lines).length ? { PartOfSpeech: 'adjective', Forms: Object.entries(lines).map(([key, form]) => `${key}: ${form}`).join('<br>') } : { PartOfSpeech: 'adjective' });

/** Polish nouns of the first few genitive groups, two of each, and one with a change of its own. */
export const POLISH = {
  lampa: nounNote('pl', 'f', 'lampa lampę lampy lampie lampą lampie', 'lampy lampy lamp lampach lampami lampom'),
  zupa: nounNote('pl', 'f', 'zupa zupę zupy zupie zupą zupie', 'zupy zupy zup zupach zupami zupom'),
  kot: nounNote('pl', 'm', 'kot kota kota kocie kotem kotu', 'koty koty kotów kotach kotami kotom'),
  sąsiad: nounNote('pl', 'm', 'sąsiad sąsiada sąsiada sąsiedzie sąsiadem sąsiadowi', 'sąsiedzi sąsiadów sąsiadów sąsiadach sąsiadami sąsiadom'),
  most: nounNote('pl', 'm', 'most most mostu moście mostem mostowi', 'mosty mosty mostów mostach mostami mostom'),
  parasol: nounNote('pl', 'm', 'parasol parasol parasola parasolu parasolem parasolowi', 'parasole parasole parasoli parasolach parasolami parasolom'),
  bilet: nounNote('pl', 'm', 'bilet bilet biletu bilecie biletem biletowi', 'bilety bilety biletów biletach biletami biletom'),
  kino: nounNote('pl', 'n', 'kino kino kina kinie kinem kinu', 'kina kina kin kinach kinami kinom'),
  pióro: nounNote('pl', 'n', 'pióro pióro pióra piórze piórem pióru', 'pióra pióra piór piórach piórami piórom'),
};
export const NOWY = adjectiveNote('nowy', {
  'accusative · masculine': 'nowy', 'accusative · masculine animate': 'nowego', 'accusative · feminine': 'nową', 'accusative · neuter': 'nowe',
  'genitive · masculine': 'nowego', 'genitive · feminine': 'nowej',
  'nominative · masculine': 'nowy', 'nominative · feminine': 'nowa', 'nominative · neuter': 'nowe',
});

/** German nouns with their case forms, for the articles. */
export const GERMAN = {
  Tisch: nounNote('de', 'm', 'Tisch Tisch Tisch Tisches', 'Tische Tische Tischen Tische'),
  Lampe: nounNote('de', 'f', 'Lampe Lampe Lampe Lampe', 'Lampen Lampen Lampen Lampen'),
  Auto: nounNote('de', 'n', 'Auto Auto Auto Autos', 'Autos Autos Autos Autos'),
};
