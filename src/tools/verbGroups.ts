import type { WordForm } from '../core/forms';
import type { Language } from '../reader/api';
import { DERIVED_FORMS, FORM_LABELS } from './frames';
import { FRENCH } from './french/verbGroups';
import { GERMAN } from './german/verbGroups';
import { GREEK } from './greek/verbGroups';
import { JAPANESE } from './japanese/verbGroups';
import { NORWEGIAN } from './norwegian/verbGroups';
import { POLISH } from './polish/verbGroups';
import { RUSSIAN } from './russian/verbGroups';
import { SPANISH } from './spanish/verbGroups';
import type { FormAt, ModelVerb, TenseGroups, VerbGroup } from './verbRules';

export type { ModelVerb, VerbGroup } from './verbRules';

/**
 * Verb groups: the verbs that make a tense the same way (Spanish's -ar, -er and -ir verbs, Polish's -ować verbs), each
 * taught and practiced as a lesson of its own before any card asks for one of its forms (conjugationTables.ts,
 * tableHolds.ts). A group is a rule, and a verb is in the first group whose rule gives every form its note has. So a
 * verb the rules don't cover (tener, iść) is never taken for one of a group: it's learned on its own.
 */
const VERB_GROUPS: Partial<Record<Language, TenseGroups>> = { es: SPANISH, fr: FRENCH, de: GERMAN, pl: POLISH, ru: RUSSIAN, el: GREEK, nb: NORWEGIAN, ja: JAPANESE };

/** A tense's groups in the order they're taught; none for a tense with no lesson of its own. */
export const tenseGroups = (language: Language, tense: string): readonly VerbGroup[] => VERB_GROUPS[language]?.[tense] ?? [];
export const groupedTenses = (language: Language): string[] => Object.keys(VERB_GROUPS[language] ?? {});
export const verbGroup = (language: Language, tense: string, id: string): VerbGroup | undefined => tenseGroups(language, tense).find((g) => g.id === id);

/** The labels of a tense's Forms lines, in the order the fill writes them and a group's rule gives them. */
export const tenseLabels = (language: Language, tense: string): string[] => (FORM_LABELS[language] ?? []).flatMap((key) => {
  const [group, label] = key.split(' · ');
  return group === tense && label && !DERIVED_FORMS[key] ? [label] : [];
});

type Forms = readonly WordForm[];

/** A form's words as a rule writes them, without what isn't the verb's own: capitals, the Russian -ся, where a stress falls on е. */
function wordsOf(language: Language, tense: string, text: string): string[] {
  const words = text.toLocaleLowerCase().split(/[\s/'’-]+/).filter(Boolean);
  if (language === 'ru') return words.map((w) => w.replace(/ё/g, 'е').replace(/(?<=..)с[яь]$/, ''));
  // Levántate and levantándose are levanta and levantando with a pronoun on the end.
  if (language === 'es' && (tense === 'imperative' || tense === 'progressive')) {
    return words.flatMap((w) => { const verb = /^(.{2,})(?:me|te|se|la|lo|las|los|le)$/.exec(w)?.[1]; return verb ? [w, verb.normalize('NFD').replace(/\u0301/g, '')] : [w]; });
  }
  return words;
}

/** The verbs an Entry can be, each word of it: without its pronoun, and for a German separable verb without the part that comes off. */
function bareVerbs(language: Language, entry: string, forms: Forms): string[] {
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
  const lines = new Map(forms.map((f) => [f.key, f.answers]));
  const has = tenseLabels(language, tense).map((label) => lines.get(`${tense} · ${label}`)?.map((a) => new Set(wordsOf(language, tense, a))));
  if (has.every((a) => !a)) return undefined;
  const at = formAt({ forms }, language);
  const verbs = bareVerbs(language, entry, forms);
  const fits = (made: readonly string[]) => has.every((answers, i) => {
    if (!answers) return true;
    const words = wordsOf(language, '', made[i]);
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

const formAt = (verb: { forms: Forms }, language: Language): FormAt => {
  const lines = new Map(verb.forms.map((f) => [f.key, f.answers]));
  return (key) => [...new Set((lines.get(key) ?? []).flatMap((a) => wordsOf(language, '', a)))];
};

/** Which labels of a tense have the form `group`'s rule gives the verb: for tener as an -er verb, nosotros and vosotros. Undefined for a verb the rule can't be used on. */
export function labelsMadeBy(language: Language, tense: string, group: VerbGroup, verb: { entry: string; forms: Forms }): string[] | undefined {
  const made = bareVerbs(language, verb.entry, verb.forms).flatMap((v) => group.make(v, formAt(verb, language)));
  if (!made.length) return undefined;
  return tenseLabels(language, tense).filter((label, i) => {
    const said = verb.forms.find((f) => f.key === `${tense} · ${label}`)?.answers.map((a) => new Set(wordsOf(language, tense, a))) ?? [];
    return made.some((forms) => said.some((a) => wordsOf(language, '', forms[i]).every((w) => a.has(w))));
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
  const at = formAt(verb, language);
  const verbs = bareVerbs(language, verb.entry, verb.forms);
  const isTyped = (made: readonly string[]) => { const said = wordsOf(language, '', made[place] ?? ''); return said.length > 0 && said.every((w) => words.has(w)); };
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
