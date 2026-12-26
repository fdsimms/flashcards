import type { Language } from '../reader/api';
import { isAdjectives, isCaseForm } from './lessonKeys';

/**
 * How a question says which form it wants, wherever a form is typed: Practice the forms, a tense or verb card, Practice
 * forms and the weekly test. A Forms line's own name ("future · εγώ", "polite · past negative") is what the dictionary
 * calls the form, not what its lesson called it, and never says whether θα or a pronoun is typed too. A new place that
 * asks for a form takes its words from here, and checks the answer with `checkTense` (tenseCards.ts), which takes it with or
 * without what was printed beside the blank.
 */

/** A Forms group whose own name says too little for a card's title: Greek's "past" is the simple past, beside its imperfect. */
const TITLES: Partial<Record<Language, Readonly<Record<string, string>>>> = { el: { past: 'simple past' } };
export const tenseName = (language: Language, tense: string): string => TITLES[language]?.[tense] ?? tense;

const COMMAND = { imperative: 'command' };
/** A form in its lesson's words, where the Forms field's own name isn't one the learner has met. Japanese is by the whole line, since its lessons are. */
const NAMES: Partial<Record<Language, Readonly<Record<string, string>>>> = {
  es: { ...COMMAND, perfect: 'present perfect' },
  fr: { ...COMMAND, perfect: 'past (passé composé)', future: 'simple future' },
  de: { ...COMMAND, past: 'simple past' },
  pl: COMMAND,
  ru: COMMAND,
  nb: { ...COMMAND, perfect: 'present perfect' },
  el: { future: 'future with θα', subjunctive: 'verbs after να' },
  ja: {
    'polite · present': 'polite form (ます)',
    'polite · past': 'polite past',
    'polite · negative': 'polite negative',
    'polite · past negative': 'polite past negative',
    'past · plain': 'plain past',
    'negative · plain': 'plain negative',
    'negative · plain past': 'plain past negative',
    'te-form · plain': 'て form',
    'desire · plain': '"want to" form (たい)',
    'desire · negative': '"don\'t want to" form',
    'desire · past': '"wanted to" form',
    'volitional · plain': 'plain "let\'s" form',
    'volitional · polite': 'polite "let\'s" form',
    'conditional · たら': '"if" form with たら',
    'conditional · ば': '"if" form with ば',
    'causative · plain': 'causative (make or let)',
    'causative · polite': 'polite causative (make or let)',
    'potential · plain': '"can" form (potential)',
    'passive · plain': 'passive',
    'imperative · plain': 'command',
  },
};

/** What a form is called in a question: "future with θα", "polite past negative". A noun's case, or anything with no lesson name, keeps its own; a noun's lesson is "genitive" or "genitive plural". */
export function taughtName(language: Language | undefined, group: string, label = ''): string {
  if (isCaseForm(group)) return group.replace(' · singular', '').replace(' · ', ' ');
  const names = language && NAMES[language];
  return names?.[`${group} · ${label}`] ?? names?.[group] ?? (language ? tenseName(language, group) : group);
}

/**
 * What the verbs of a tense are headed where they're picked from: "Verbs in the present", "Verbs after να", "Nouns in the genitive".
 * An adjective's lesson can be on several kinds of form, so `group` says which is being picked for: "Adjectives in the past".
 */
export function verbsTitle(language: Language, tense: string, group = tense): string {
  if (group === 'before a noun') return 'Adjectives before a noun';
  if (isCaseForm(tense)) return `Nouns in the ${taughtName(language, tense)}`;
  if (tense === 'imperative') return 'Verbs in commands';
  if (language === 'el' && tense === 'subjunctive') return 'Verbs after να';
  // Japanese's are names of forms, not of times: "the polite form", but "the past".
  const form = language === 'ja' && !/form$|^past$/.test(group) ? ' form' : '';
  return `${isAdjectives(tense) ? 'Adjectives' : 'Verbs'} in the ${taughtName(language, group)}${form}`;
}

/** Whether a form's name already holds its label ("polite past negative"), so nothing says the label beside it. */
export const namesWhole = (language: Language | undefined, group: string, label: string): boolean => !!language && !!NAMES[language]?.[`${group} · ${label}`];

/**
 * The word a tense always comes after, printed so that only the verb is typed. Greek's lines hold it ("θα γράψω") and so do
 * its answers; que is no part of a Spanish or French line. Typed or left out, the answer counts either way (`checkTense`).
 */
const LEADS: Partial<Record<Language, Readonly<Record<string, string>>>> = {
  el: { future: 'θα', subjunctive: 'να' },
  es: { 'present subjunctive': 'que' },
  fr: { subjunctive: 'que' },
};
export const formLead = (language: Language, tense: string): string | undefined => LEADS[language]?.[tense];

/** Who a form is said by, without what a Polish line adds of their gender: "ja (m)" is "ja". */
export const spokenPerson = (person: string): string => person.replace(/ \([mf]\)$/, '');

/** What is printed before the blank: "il", "εγώ θα", "que él", "qu'il". */
export function beforeBlank(language: Language, tense: string, person: string): string {
  const who = spokenPerson(person);
  const lead = formLead(language, tense);
  if (!lead) return who;
  if (lead !== 'que') return `${who} ${lead}`;
  return language === 'fr' && /^[aeio]/i.test(who) ? `qu'${who}` : `que ${who}`;
}

/** The helping verb a tense's answer holds beside the verb, by the name its lesson gives it. */
const HELPERS: Partial<Record<Language, Readonly<Record<string, string>>>> = {
  es: { perfect: 'haber', progressive: 'estar' },
  fr: { perfect: 'avoir or être' },
  de: { perfect: 'haben or sein' },
  nb: { perfect: 'har' },
  el: { perfect: 'έχω', pluperfect: 'είχα' },
  ru: { future: 'буду' },
};

/** Whether a verb's Entry is reflexive ("se lever", "sich erholen", "levantarse", "bać się"). */
export function isReflexive(language: Language, entry: string): boolean {
  const e = entry.trim().toLowerCase();
  if (language === 'fr') return /^(se |s'|s’)/.test(e);
  if (language === 'de') return e.startsWith('sich ');
  if (language === 'es') return /se$/.test(e.split(' ')[0]) && e.split(' ')[0].length > 3 && /(ar|er|ir)se$/.test(e.split(' ')[0]);
  if (language === 'pl') return /(^| )się( |$)/.test(e);
  if (language === 'nb') return / seg( |$)/.test(e);
  return false;
}

/** What to type in a tense made with a helping verb, whichever verb it's asked of. */
export function helperNote(language: Language, tense: string): string | undefined {
  const helper = HELPERS[language]?.[tense];
  return helper && `Type a form of ${helper} and the verb.`;
}

/**
 * What to type, where it's more than the verb's one word: "Type a form of έχω and the verb." Read off the answer, so a Russian
 * perfective's one-word future (добьюсь) says nothing, and буду with an imperfective is asked for.
 */
export function formNote(language: Language, q: { tense: string; person: string; entry: string; answers: readonly string[] }): string | undefined {
  let answer = q.answers[0] ?? '';
  for (const printed of [spokenPerson(q.person), formLead(language, q.tense)]) if (printed && answer.startsWith(`${printed} `)) answer = answer.slice(printed.length + 1);
  if (!answer.trim().includes(' ')) return undefined;
  const helper = helperNote(language, q.tense);
  const pronoun = !isReflexive(language, q.entry) ? undefined : language === 'pl' ? 'się' : 'its pronoun';
  if (helper) return pronoun ? helper.replace(' and the verb.', `, the verb and ${pronoun}.`) : helper;
  return pronoun && `Type the verb and ${pronoun}.`;
}

/** The form a tense is made from, as its lesson says: shown over a table to fill in, so it can be worked out rather than remembered. */
const BASES: Partial<Record<Language, Readonly<Record<string, { key: string; name: string }>>>> = {
  el: {
    future: { key: 'past · εγώ', name: 'Simple past' },
    subjunctive: { key: 'past · εγώ', name: 'Simple past' },
    perfect: { key: 'future · αυτός', name: 'Future with αυτός' },
    pluperfect: { key: 'perfect · αυτός', name: 'Perfect with αυτός' },
  },
  es: { 'present subjunctive': { key: 'present · yo', name: 'Present with yo' } },
  fr: { imperfect: { key: 'present · nous', name: 'Present with nous' }, subjunctive: { key: 'present · ils', name: 'Present with ils' } },
};
export const formBase = (language: Language, tense: string): { key: string; name: string } | undefined => BASES[language]?.[tense];

/** `würde` for each person, which with the infinitive says the same as most verbs' own subjunctive II ("ich würde gehen" for "ich ginge"). */
const WUERDE: Readonly<Record<string, string>> = { ich: 'würde', du: 'würdest', er: 'würde', wir: 'würden', ihr: 'würdet', sie: 'würden' };

/** Ways of saying a form its Forms line doesn't list but its lesson teaches: German's würde with the infinitive. */
export function alsoSaid(language: Language, tense: string, person: string, entry: string): string[] {
  const aux = language === 'de' && tense === 'subjunctive II' ? WUERDE[person] : undefined;
  return aux && /^[\p{L}]+$/u.test(entry.trim()) ? [`${aux} ${entry.trim()}`] : [];
}
