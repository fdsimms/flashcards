import { pl, sg } from './lessonKeys';
import type { FormAt, TenseGroups, VerbGroup } from './verbRules';

/**
 * What a language's noun groups (`<language>/nounGroups.ts`) are written with. A noun's case endings are taught as a
 * verb's are (verbGroups.ts): the nouns that make a case the same way are one lesson. Where a verb's lesson is on a whole
 * tense, a noun's is on one case in one number (lessonKeys.ts).
 */

/** A noun shown in a lesson, with every form written out by hand, so a table can show it in the cases learned already. */
export interface ModelNoun { meaning: string; forms: Readonly<Record<string, string>> }

/** Nouns by the word itself: the forms are the singular's, then the plural's, in the order of `cases`. */
export function modelNouns(cases: readonly string[], list: Readonly<Record<string, readonly [meaning: string, singular: string, plural: string]>>): Readonly<Record<string, ModelNoun>> {
  return Object.fromEntries(Object.entries(list).map(([entry, [meaning, one, many]]) => {
    const [singular, plural] = [one.split(' '), many.split(' ')];
    if (singular.length !== cases.length || plural.length !== cases.length) throw new Error(`${entry} needs ${cases.length} forms in each number`);
    return [entry, { meaning, forms: Object.fromEntries(cases.flatMap((kase, i) => [[sg(kase), singular[i]], [pl(kase), plural[i]]])) }];
  }));
}

/** A case's group as it's written: its models by name. */
export type NounGroup = Omit<VerbGroup, 'models'> & { models: readonly string[] };

export const formsAt = (forms: Readonly<Record<string, string>>): FormAt => (key) => (forms[key] ? [forms[key]] : []);

/** A language's noun groups with their models filled in. */
export function nounGroups(nouns: Readonly<Record<string, ModelNoun>>, cases: Readonly<Record<string, readonly NounGroup[]>>): TenseGroups {
  return Object.fromEntries(Object.entries(cases).map(([key, groups]) => [key, groups.map((group): VerbGroup => ({
    ...group,
    models: group.models.map((entry) => {
      const { meaning, forms } = nouns[entry];
      // The one of the rule's choices that is this noun's own.
      const way = group.make(entry, formsAt(forms)).findIndex(([made]) => made === forms[key]);
      return { entry, meaning, from: forms, way };
    }),
  }))]));
}

/** One form for each way of making it: a noun's groups each make the one form their lesson is on. */
export const either = (...forms: readonly (string | undefined)[]): (readonly string[])[] => [...new Set(forms.filter((f): f is string => !!f))].map((f) => [f]);
