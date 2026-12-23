import type { Language } from '../reader/api';

/**
 * What each language's own word for who a verb is said by means in English. A Forms line names its person in the
 * language ("present · my"), and nothing teaches those words before the first typed drill asks for one, so the drill
 * says them in English too ("my (we)").
 */
const PERSONS: Partial<Record<Language, Readonly<Record<string, string>>>> = {
  pl: { ja: 'I', 'ja (m)': 'I, a man', 'ja (f)': 'I, a woman', ty: 'you', on: 'he', ona: 'she', my: 'we', wy: 'you, plural', oni: 'they', one: 'they, no men' },
  ru: { я: 'I', ты: 'you', он: 'he', она: 'she', оно: 'it', мы: 'we', вы: 'you, plural', они: 'they' },
  es: { yo: 'I', tú: 'you', él: 'he', nosotros: 'we', vosotros: 'you, plural', ellos: 'they' },
  fr: { je: 'I', tu: 'you', il: 'he', nous: 'we', vous: 'you, plural', ils: 'they' },
  de: { ich: 'I', du: 'you', er: 'he', wir: 'we', ihr: 'you, plural', sie: 'they' },
  el: { εγώ: 'I', εσύ: 'you', αυτός: 'he', εμείς: 'we', εσείς: 'you, plural', αυτοί: 'they' },
  nb: { jeg: 'I', du: 'you' },
};

/** What a language's word for who a verb is said by means in English ("il" is "he"), or undefined for a line that isn't a person. */
export const englishPerson = (language: Language, person: string): string | undefined => PERSONS[language]?.[person];

/** A person as a drill names it: "my (we)", "ja (I, a man)". Anything that isn't a person of the language ("plural", "gerund") stays as it is. */
export function personLabel(language: Language | undefined, person: string): string {
  const english = language && PERSONS[language]?.[person];
  return english ? `${person.replace(/ \([mf]\)$/, '')} (${english})` : person;
}

/** A Forms line's name with its person in English: "present · ty (you)". */
export const formLabel = (language: Language | undefined, key: string | undefined): string | undefined =>
  key?.split(' · ').map((part, i) => (i ? personLabel(language, part) : part)).join(' · ');
