import type { Language } from '../reader/api';
import { namesWhole, spokenPerson, taughtName } from './formAsk';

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
  // One line for two persons whose form is the same ("yo / él"): each in English.
  if (person.includes(' / ')) return person.split(' / ').map((p) => personLabel(language, p)).join(' / ');
  const english = language && PERSONS[language]?.[person];
  return english ? `${spokenPerson(person)} (${english})` : person;
}

/** A Forms line's name in its lesson's words, with its person in English: "present, ty (you)", "polite past", "genitive plural". */
export function formLabel(language: Language | undefined, key: string | undefined): string | undefined {
  if (!key) return undefined;
  const [group, label = ''] = key.split(' · ');
  const name = taughtName(language, group, label);
  if (!label || namesWhole(language, group, label)) return name;
  return language && englishPerson(language, label) ? `${name}, ${personLabel(language, label)}` : `${name} ${label}`;
}

/**
 * What a form question asks for, a pill each: which form, then who by ("present", "yo (I)"). One pill where the form's name says
 * it all ("polite past"). A question for forms of two kinds spelled the same (`mergeSentencePrompts`) names each of them.
 */
export function formPills(language: Language | undefined, asked: { group: string; label: string }): string[] {
  const { group, label } = asked;
  if (!group) return [label.split(' / ').map((part) => (part.includes(' · ') ? formLabel(language, part) : part)).join(' / ')].filter(Boolean);
  const labels = label.split(' / ');
  if (labels.every((l) => namesWhole(language, group, l))) return [labels.map((l) => taughtName(language, group, l)).join(' / ')];
  return [taughtName(language, group), personLabel(language, label)].filter(Boolean);
}
