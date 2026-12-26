/** What a language's verb groups (`<language>/verbGroups.ts`) are written with. How they're used is in verbGroups.ts. */

/** The words of a verb's own form by its Forms key ("present · yo"), for a tense built on another: que hable from hablo. */
export type FormAt = (key: string) => readonly string[];

/** A verb whose table a group's lesson shows. `from` holds the forms its rule builds on. */
export interface ModelVerb {
  entry: string;
  meaning: string;
  /** Its kana, for a Japanese verb written with kanji. */
  kana?: string;
  from?: Readonly<Record<string, string>>;
  /** Which of its rule's lists of forms are its own, where that isn't the first. */
  way?: number;
}

/** Verbs that make a tense the same way, taught and practiced as one lesson. */
export interface VerbGroup {
  id: string;
  /** What its lesson is called after the tense: "-ar verbs". Empty where every verb makes the tense one way. */
  name: string;
  /** One of its verbs, after "is": "an -ar verb". */
  one: string;
  /** What its endings are called when typed on another verb: "-ar", for "You used the -ar ending." */
  ending?: string;
  /** What a noun group's form is called where that isn't its ending: "the ending for people and animals", after "You used". */
  used?: string;
  /** What its lesson is headed, where that isn't its tense and its name: "Dative: der, die, das". */
  title?: string;
  /** Another group's verbs with something changed in some forms (pensar is an -ar verb): shown beside that group, the change picked out. */
  change?: true;
  /** How the forms are made, in plain sentences. */
  rule: string;
  /** At least two, so the one shown is never the verb filled in. */
  models: readonly ModelVerb[];
  /**
   * The forms the rule gives a verb, one per label of the tense in the order the Forms field has them. More than one list
   * where the rule leaves a choice (o to ue, or u to ue). Empty for a verb it can't be used on.
   */
  make: (verb: string, at: FormAt) => readonly (readonly string[])[];
}

/** A tense's groups, in the order they're taught. */
export type TenseGroups = Readonly<Record<string, readonly VerbGroup[]>>;

/** `stem` with each ending on it ("-" is none). */
export const add = (stem: string, endings: string): string[] => endings.split(' ').map((e) => (e === '-' ? stem : stem + e));

/** `verb` without the first of `endings` it has, or undefined. A verb that is nothing but an ending (ir) has no stem. */
export function cut(verb: string, ...endings: readonly string[]): string | undefined {
  const ending = endings.find((e) => verb.endsWith(e) && verb.length > e.length);
  return ending === undefined ? undefined : verb.slice(0, -ending.length);
}

/** The lists of forms without the ones a rule couldn't make. */
export const ways = (...lists: readonly (readonly string[] | undefined)[]): (readonly string[])[] => lists.filter((l): l is readonly string[] => !!l);

export const model = (entry: string, meaning: string, from?: Readonly<Record<string, string>>, way?: number): ModelVerb => ({ entry, meaning, ...(from ? { from } : {}), ...(way ? { way } : {}) });
