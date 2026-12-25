/**
 * A Spanish or a French noun's plural, worked out from its spelling. Their notes have no Plural line, since the
 * plural follows from the word (server/mcp omnilanguage.py asks for one in German, Greek and Norwegian, where it doesn't), and
 * a sentence for two of something needs it ("Dos cafés, por favor"). The few that don't follow the rules are listed.
 * A word this can't be sure of gives nothing, and is left out of those sentences. Pure, so it's tested.
 */

const SPANISH_IRREGULAR: Readonly<Record<string, string>> = { carácter: 'caracteres', régimen: 'regímenes', espécimen: 'especímenes', club: 'clubes', álbum: 'álbumes', papá: 'papás', sofá: 'sofás' };

const BARE: Readonly<Record<string, string>> = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };
const ACCENTED: Readonly<Record<string, string>> = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' };

/** Spanish, for one word: café, cafés; pan, panes; luz, luces; lunes, lunes. */
function spanishWord(word: string): string | undefined {
  const known = SPANISH_IRREGULAR[word.toLowerCase()];
  if (known) return known;
  if (/[aeouáéóú]$/i.test(word) || /[^aeiouáéíóú]i$/i.test(word)) return `${word}s`;
  if (/[iíý]$/i.test(word)) return undefined;
  const syllables = word.match(/[aeiouáéíóúü]+/gi)?.length ?? 0;
  // The accent of a stressed last syllable goes once there is one more after it (canción, canciones), except where it holds two vowels apart (país, países).
  const unaccented = /[aeo][íú][^aeiouáéíóú]*$/i.test(word) ? word : word.replace(/([áéíóú])([^aeiouáéíóú]*)$/i, (_, vowel: string, end: string) => `${BARE[vowel.toLowerCase()]}${end}`);
  // Ending in s with the stress before it, the word is its own plural: el lunes, los lunes; el paraguas, los paraguas.
  if (/[sx]$/i.test(word)) return syllables > 1 && !/[áéíóú][^aeiouáéíóú]*$/i.test(word) ? word : `${unaccented}es`;
  if (/z$/i.test(word)) return `${unaccented.slice(0, -1)}ces`;
  // Stressed on the last syllable but one with nothing written, the stress needs its accent once a syllable is added: joven, jóvenes.
  if (/n$/i.test(word) && syllables > 1 && !/[áéíóú]/i.test(word)) return `${word.replace(/([aeiou])([^aeiou]+[aeiou]+n)$/i, (_, vowel: string, end: string) => `${ACCENTED[vowel.toLowerCase()]}${end}`)}es`;
  if (/(?:[lrndjy]|ch)$/i.test(word)) return `${unaccented}es`;
  // A borrowed word: robots, tickets.
  return /[a-z]$/i.test(word) ? `${word}s` : undefined;
}

const FRENCH_IRREGULAR: Readonly<Record<string, string>> = {
  œil: 'yeux', ciel: 'cieux', monsieur: 'messieurs', madame: 'mesdames', mademoiselle: 'mesdemoiselles', travail: 'travaux', vitrail: 'vitraux', corail: 'coraux', bail: 'baux',
  bijou: 'bijoux', caillou: 'cailloux', chou: 'choux', genou: 'genoux', hibou: 'hiboux', joujou: 'joujoux', pou: 'poux', pneu: 'pneus', bleu: 'bleus',
  bal: 'bals', carnaval: 'carnavals', festival: 'festivals', récital: 'récitals', régal: 'régals',
  'grand-mère': 'grands-mères', 'grand-père': 'grands-pères', 'petit-déjeuner': 'petits-déjeuners', 'petit-fils': 'petits-fils', 'petite-fille': 'petites-filles', 'week-end': 'week-ends', 'rendez-vous': 'rendez-vous', 't-shirt': 't-shirts',
  'petit déjeuner': 'petits déjeuners',
};

/** French, for one word: pomme, pommes; gâteau, gâteaux; journal, journaux; bras, bras. */
function frenchWord(word: string): string | undefined {
  const known = FRENCH_IRREGULAR[word.toLowerCase()];
  if (known) return known;
  if (word.includes('-')) return undefined;
  if (/[sxz]$/i.test(word)) return word;
  if (/(?:au|eu)$/i.test(word)) return `${word}x`;
  if (/al$/i.test(word)) return `${word.slice(0, -1)}ux`;
  return `${word}s`;
}

const RULES: Readonly<Record<string, { word: (w: string) => string | undefined; joins: RegExp }>> = {
  es: { word: spanishWord, joins: / (?:de|del|para|con|sin) / },
  fr: { word: frenchWord, joins: / (?:de|du|des|à|au|aux|en) | d'/ },
};

/** Whether a language's nouns make their plural by rule, so a note without one still has one. */
export const pluralByRule = (language: string): boolean => language in RULES;

/** The plural of a noun written without its article, or undefined where the rules can't say. "Pomme de terre" changes its first word. */
export function regularPlural(language: string, noun: string): string | undefined {
  const rule = RULES[language];
  const phrase = noun.trim();
  if (!rule || !phrase) return undefined;
  const whole = language === 'fr' ? FRENCH_IRREGULAR[phrase.toLowerCase()] : undefined;
  if (whole) return whole;
  const at = phrase.search(rule.joins);
  if (at > 0) {
    const first = phrase.slice(0, at);
    const plural = first.includes(' ') ? undefined : rule.word(first);
    return plural && `${plural}${phrase.slice(at)}`;
  }
  return phrase.includes(' ') ? undefined : rule.word(phrase);
}
