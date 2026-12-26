import type { WordForm } from '../core/forms';
import type { Language } from '../reader/api';
import { adjectiveLine, adjectiveRows, lessonLines } from './adjectiveRows';
import { DERIVED_FORMS, FORM_LABELS } from './frames';
import { FRENCH } from './french/verbGroups';
import { GERMAN } from './german/verbGroups';
import { GREEK_NOUN_GROUPS } from './greek/nounGroups';
import { GREEK } from './greek/verbGroups';
import { JAPANESE_ADJECTIVES } from './japanese/adjectiveGroups';
import { JAPANESE } from './japanese/verbGroups';
import { NORWEGIAN_ADJECTIVES } from './norwegian/adjectiveGroups';
import { NORWEGIAN } from './norwegian/verbGroups';
import { isAdjectives, isCaseForm, isPhrases, lineKey, pl, sg } from './lessonKeys';
import { PHRASE_GROUPS } from './phraseGroups';
import { POLISH_NOUN_GROUPS } from './polish/nounGroups';
import { POLISH } from './polish/verbGroups';
import { RUSSIAN_NOUN_GROUPS } from './russian/nounGroups';
import { RUSSIAN } from './russian/verbGroups';
import { SPANISH } from './spanish/verbGroups';
import type { FormAt, ModelVerb, TenseGroups, VerbGroup } from './verbRules';

export type { ModelVerb, VerbGroup } from './verbRules';

/**
 * Verb groups: the verbs that make a tense the same way (Spanish's -ar, -er and -ir verbs, Polish's -ować verbs), each
 * taught and practiced as a lesson of its own before any card asks for one of its forms (conjugationTables.ts,
 * tableHolds.ts). A group is a rule, and a verb is in the first group whose rule gives every form its note has. So a
 * verb the rules don't cover (tener, iść) is never taken for one of a group: it's learned on its own.
 *
 * A noun's cases are taught the same way (`<language>/nounGroups.ts`): Polish's nouns in -a in the genitive, then people and
 * animals. There a "tense" is one case in one number (lessonKeys.ts), and a "verb" is a noun. So are articles and
 * adjectives, whose groups are the cases (phraseGroups.ts). Norwegian's and Japanese's adjectives have groups of their own
 * (`<language>/adjectiveGroups.ts`): there a "tense" is one card's forms (adjectiveRows.ts), and a "verb" an adjective.
 */
const VERB_GROUPS: Partial<Record<Language, TenseGroups>> = {
  es: SPANISH, fr: FRENCH,
  nb: { ...NORWEGIAN, ...NORWEGIAN_ADJECTIVES },
  ja: { ...JAPANESE, ...JAPANESE_ADJECTIVES },
  de: { ...GERMAN, ...PHRASE_GROUPS.de },
  pl: { ...POLISH, ...POLISH_NOUN_GROUPS, ...PHRASE_GROUPS.pl },
  ru: { ...RUSSIAN, ...RUSSIAN_NOUN_GROUPS, ...PHRASE_GROUPS.ru },
  el: { ...GREEK, ...GREEK_NOUN_GROUPS, ...PHRASE_GROUPS.el },
};

/** A tense's groups in the order they're taught; none for a tense with no lesson of its own. */
export const tenseGroups = (language: Language, tense: string): readonly VerbGroup[] => VERB_GROUPS[language]?.[tense] ?? [];
export const groupedTenses = (language: Language): string[] => Object.keys(VERB_GROUPS[language] ?? {});
export const verbGroup = (language: Language, tense: string, id: string): VerbGroup | undefined => tenseGroups(language, tense).find((g) => g.id === id);

/** The lesson a Forms line is taught in: its own where that's a noun's case and number, or else its tense. */
export const lessonOf = (language: Language, key: string): string => (tenseGroups(language, key).length ? key : key.split(' · ')[0]);
/** The same for a word's own line: an adjective's shares its name with a verb's or a noun's ("negative · plain"). */
export const wordLesson = (language: Language, key: string, adjective: boolean): string => (adjective ? adjectiveLine(language, key)?.tense ?? key.split(' · ')[0] : lessonOf(language, key));

/** The lessons there are on a tense, or on a noun's case: its singular's, then its plural's. */
export const lessonsOn = (language: Language, group: string): string[] => [group, sg(group), pl(group)].filter((key) => tenseGroups(language, key).length > 0);

/** The labels of a tense's Forms lines, in the order the fill writes them and a group's rule gives them. A noun's lesson is on one line, whose label is its whole key. */
export const tenseLabels = (language: Language, tense: string): string[] => (isAdjectives(tense) ? adjectiveRows(tense).filter((row) => row.keys.length).map((row) => row.label)
  : isCaseForm(tense) || isPhrases(tense) ? [tense] : (FORM_LABELS[language] ?? []).flatMap((key) => {
  const [group, label] = key.split(' · ');
  return group === tense && label && !DERIVED_FORMS[key] ? [label] : [];
}));

type Forms = readonly WordForm[];

/** A form's words as a rule writes them, without what isn't the verb's own: capitals, the Russian -ся, where a stress falls on е. */
function wordsOf(language: Language, tense: string, text: string): string[] {
  const words = text.toLocaleLowerCase().split(/[\s/'’-]+/).filter(Boolean);
  // A noun's own -сь (гусь) is no part to take off.
  if (language === 'ru') return words.map((w) => (isCaseForm(tense) ? w.replace(/ё/g, 'е') : w.replace(/ё/g, 'е').replace(/(?<=..)с[яь]$/, '')));
  // Levántate and levantándose are levanta and levantando with a pronoun on the end.
  if (language === 'es' && (tense === 'imperative' || tense === 'progressive')) {
    return words.flatMap((w) => { const verb = /^(.{2,})(?:me|te|se|la|lo|las|los|le)$/.exec(w)?.[1]; return verb ? [w, verb.normalize('NFD').replace(/\u0301/g, '')] : [w]; });
  }
  return words;
}

/** What a rule makes, in words: nothing comes off but where a noun's words are read as they are. */
const madeWords = (language: Language, tense: string, text: string): string[] => wordsOf(language, isCaseForm(tense) ? tense : '', text);

/** The word a noun's cases are made from: its nominative singular, where its note has one, since an Entry can be written with more ("ten ptak"). */
const nounForm = (forms: Forms): readonly string[] | undefined => forms.find((f) => f.key === 'nominative · singular')?.answers;

/** The verbs an Entry can be, each word of it: without its pronoun, and for a German separable verb without the part that comes off. */
function bareVerbs(language: Language, tense: string, entry: string, forms: Forms): string[] {
  if (isCaseForm(tense)) return (nounForm(forms) ?? [entry]).flatMap((form) => wordsOf(language, tense, form));
  const words = wordsOf(language, '', entry);
  if (language === 'es') return words.flatMap((w) => { const verb = /^(.+[aeií]r)(?:me|te|se|la|lo|las|los)$/.exec(w)?.[1]; return verb ? [verb] : [w]; });
  if (language !== 'de') return words;
  const said = new Set(forms.flatMap((f) => f.answers.flatMap((a) => wordsOf(language, '', a).slice(1))));
  return words.flatMap((w) => [w, ...[...said].filter((p) => w.startsWith(p) && w.length - p.length > 2).map((p) => w.slice(p.length))]);
}

const found = new WeakMap<Forms, Map<string, VerbGroup | undefined>>();

/** The group a verb makes a tense by, or undefined for one that is learned on its own (or has no forms in it). */
export function groupOf(language: Language, tense: string, verb: { entry: string; forms: Forms }): VerbGroup | undefined {
  let known = found.get(verb.forms);
  if (!known) found.set(verb.forms, known = new Map());
  if (!known.has(tense)) known.set(tense, findGroup(language, tense, verb));
  return known.get(tense);
}

function findGroup(language: Language, tense: string, { entry, forms }: { entry: string; forms: Forms }): VerbGroup | undefined {
  const groups = tenseGroups(language, tense);
  if (!groups.length) return undefined;
  const lines = new Map(lessonLines(tense, forms).map((f) => [f.key, f.answers]));
  const has = tenseLabels(language, tense).map((label) => lines.get(lineKey(tense, label))?.map((a) => new Set(wordsOf(language, tense, a))));
  if (has.every((a) => !a)) return undefined;
  const at = formAt({ forms }, language, tense);
  const verbs = bareVerbs(language, tense, entry, forms);
  const fits = (made: readonly string[]) => has.every((answers, i) => {
    if (!answers) return true;
    const words = madeWords(language, tense, made[i]);
    return answers.some((a) => words.every((w) => a.has(w)));
  });
  return groups.find((g) => verbs.some((v) => g.make(v, at).some(fits)));
}

/** A model verb's forms by label, as its group's rule makes them; a Japanese one's in kana too. */
export const modelForms = (language: Language, tense: string, group: VerbGroup, index: number): Record<string, string[]> => madeForms(language, tense, group, group.models[index]);

/** The forms a group's rule gives a model verb, its own group's or not: what pensar would be as a plain -ar verb. */
export function madeForms(language: Language, tense: string, group: VerbGroup, { entry, kana, from = {}, way = 0 }: ModelVerb): Record<string, string[]> {
  const at: FormAt = (key) => (from[key] ? [from[key]] : []);
  const written = group.make(entry, at)[way] ?? [];
  // A rule that builds on another form has only the written one, so its kana puts the reading in place of the kanji.
  const read = kana ? group.make(kana, at)[way]?.map((f, i) => (Object.keys(from).length ? kanaOf(written[i], entry, kana) : f)) ?? [] : [];
  return Object.fromEntries(tenseLabels(language, tense).flatMap((label, i) => (written[i] ? [[label, [...new Set([written[i], ...(read[i] ? [read[i]] : [])])]]] : [])));
}

const formAt = (verb: { forms: Forms }, language: Language, tense: string): FormAt => {
  const lines = new Map(verb.forms.map((f) => [f.key, f.answers]));
  return (key) => [...new Set((lines.get(key) ?? []).flatMap((a) => madeWords(language, tense, a)))];
};

/** Which labels of a tense have the form `group`'s rule gives the verb: for tener as an -er verb, nosotros and vosotros. Undefined for a verb the rule can't be used on. */
export function labelsMadeBy(language: Language, tense: string, group: VerbGroup, verb: { entry: string; forms: Forms }): string[] | undefined {
  const made = bareVerbs(language, tense, verb.entry, verb.forms).flatMap((v) => group.make(v, formAt(verb, language, tense)));
  if (!made.length) return undefined;
  return tenseLabels(language, tense).filter((label, i) => {
    const said = lessonLines(tense, verb.forms).find((f) => f.key === lineKey(tense, label))?.answers.map((a) => new Set(wordsOf(language, tense, a))) ?? [];
    return made.some((forms) => said.some((a) => madeWords(language, tense, forms[i]).every((w) => a.has(w))));
  });
}

/** How many letters of an infinitive are swapped to try it as another group's: barrer as barrir, pracować as pracać. */
const MOST_ENDING = 4;

/** The group a wrong answer was made by: "barrimos", typed for barrer, is made as an -ir verb. Undefined when it's no other group's form. */
export function groupTyped(language: Language, tense: string, verb: { entry: string; forms: Forms }, label: string, typed: string): VerbGroup | undefined {
  const place = tenseLabels(language, tense).indexOf(label);
  const words = new Set(wordsOf(language, tense, typed));
  const own = groupOf(language, tense, verb);
  if (place < 0 || !words.size || !own) return undefined;
  const at = formAt(verb, language, tense);
  const verbs = bareVerbs(language, tense, verb.entry, verb.forms);
  const isTyped = (made: readonly string[]) => { const said = madeWords(language, tense, made[place] ?? ''); return said.length > 0 && said.every((w) => words.has(w)); };
  return tenseGroups(language, tense).find((g) => {
    if (g === own) return false;
    const tried = new Set(verbs);
    for (const v of verbs) for (let cut = 1; cut <= MOST_ENDING && v.length - cut >= 2; cut++) {
      for (const m of g.models) for (let end = 1; end <= MOST_ENDING && end < m.entry.length; end++) tried.add(v.slice(0, -cut) + m.entry.slice(-end));
    }
    return [...tried].some((v) => g.make(v, at).some(isTyped));
  });
}

/** A Japanese form in kana, from its verb's own reading: 書いた with 書く and かく is かいた. */
function kanaOf(form: string, entry: string, kana: string): string {
  let same = 0;
  while (same < entry.length && same < kana.length && entry[entry.length - 1 - same] === kana[kana.length - 1 - same]) same++;
  const [kanji, reading] = [entry.slice(0, entry.length - same), kana.slice(0, kana.length - same)];
  return form.startsWith(kanji) ? reading + form.slice(kanji.length) : form;
}
