import { pluralOf, presentParticiple } from './englishVerbs';

/**
 * How a noun behaves in English, which its note says with an `en::` tag. A sentence frame puts the word into an English
 * template ("Do you have any {}?"), and nothing in the meaning tells a countable noun from an uncountable one, so a noun
 * with no tag is left out of every frame rather than guessed at.
 *
 * - `count`: doctor, mango, umbrella ("a mango", "mangoes")
 * - `mass`: sand, rice, tofu ("any sand", never "a sand")
 * - `plural`: socks, pants, siblings (only ever plural)
 * - `group`: family, team (one of them is several people: "I have a family", never "I'm a family")
 * - `name`: Bangkok, Monday, yesterday (no article)
 */
export const ENGLISH_NOUNS = ['count', 'mass', 'plural', 'group', 'name'] as const;
export type EnglishNoun = (typeof ENGLISH_NOUNS)[number];

export const ENGLISH_NOUN_TAG_PREFIX = 'en::';

/** The `en::` tag for what Claude's draft said a noun is, or undefined for anything else. */
export const englishNounTagOf = (value: string | undefined): string | undefined =>
  (ENGLISH_NOUNS as readonly string[]).includes(value ?? '') ? `${ENGLISH_NOUN_TAG_PREFIX}${value}` : undefined;

/** What a note's tags say its noun is. Anki ignores a tag's case. */
export const englishNounOf = (tags: readonly string[]): EnglishNoun | undefined => {
  const lower = new Set(tags.map((t) => t.toLowerCase()));
  return ENGLISH_NOUNS.find((n) => lower.has(`${ENGLISH_NOUN_TAG_PREFIX}${n}`));
};

/** A relative, said as the learner's own: "I miss my mother", not "the mother". */
const RELATIVE = /\b(?:mother|father|mom|dad|parents?|(?:grand|step)\w+|(?:older |younger |big |little )?(?:brother|sister)s?|siblings?|son|daughter|child|children|kids?|husband|wife|family|aunt|uncle|cousins?|niece|nephew)$/i;

/** The article before the slot that a noun's own words replace. */
const DETERMINER = /(\b(?:a|the|any) )?\{\}/i;

const article = (phrase: string): string => (/^(?:hour|honest|honou?r)|^(?!uni|use|usu|eu|one\b)[aeiou]/i.test(phrase) ? `an ${phrase}` : `a ${phrase}`);

/** A verb that says something about the slot in the singular ("Where is the {}?", "{} makes me happy"), which a plural can't follow. */
const SINGULAR = /(?:\b(?:is|does)\b|'s)(?: not)?(?: \w+)?(?: the)? \{\}|\{\} (?:is|makes)\b|\bis that \{\}|\bthis \{\}/i;

/**
 * The words that replace a template's article and slot for a noun, or undefined when this noun can't be said there
 * without bad English. `noun` is the first sense of its meaning, `people` whether it names a person or a place (which
 * a bare slot says as "the doctor", where a thing is said in the plural: "I like mangoes").
 */
export function nounPhrase(template: string, noun: string, kind: EnglishNoun, people: boolean, plural: boolean): string | undefined {
  const found = template.match(DETERMINER);
  if (!found) return undefined;
  const determiner = found[1]?.trim().toLowerCase();
  const before = template.slice(0, found.index);
  const several = () => (kind === 'count' || kind === 'group' ? pluralOf(noun) : noun);
  // "Two {}, please."
  if (plural) return kind === 'count' ? pluralOf(noun) : undefined;
  if (kind === 'plural' && SINGULAR.test(template)) return undefined;
  if (determiner === 'a') {
    if (kind === 'group' && /\b(?:I'm|You're|You are) $/.test(before)) return undefined;
    return kind === 'count' || kind === 'group' ? article(noun) : undefined;
  }
  if (determiner === 'any') return kind === 'name' ? undefined : `any ${several()}`;
  if (determiner === 'the') return kind === 'name' ? noun : `the ${noun}`;
  if (/\b(?:this|that|whose) $/i.test(before)) return kind === 'name' || kind === 'plural' ? undefined : noun;
  if (/\bkinds of $/i.test(before)) return kind === 'name' ? undefined : several();
  if (/\bkind of $/i.test(before)) return kind === 'name' ? undefined : noun;
  // A time: "Last week.", "Since last week.", "Since Monday."
  if (/^Last $/.test(before)) return kind === 'count' || (kind === 'name' && !/^(?:yesterday|today|tomorrow|tonight|now)$/i.test(noun)) ? noun : undefined;
  if (/^Since $/.test(before)) return kind === 'name' ? noun : kind === 'count' ? `last ${noun}` : undefined;
  // Calling someone: "Thank you, doctor!"
  if (/, $/.test(before)) return kind === 'plural' ? pluralOf(noun) : noun;
  if (kind === 'name' || kind === 'mass') return noun;
  // "Is this a mango?"
  if (/\bIs this $/.test(before)) return kind === 'plural' ? undefined : article(noun);
  if (people && RELATIVE.test(noun)) return `my ${noun}`;
  if (people && kind === 'plural') return noun;
  if (people || /^\{\} (?:is|makes)\b/.test(template)) return `the ${noun}`;
  return several();
}

/** An activity said as a verb ("to swim") after a preposition: "I'm sick of swimming.", never "sick of to swim". */
export function afterPreposition(template: string, verb: string): string {
  return /\b(?:of|in|on|about) \{\}/.test(template) ? presentParticiple(verb.replace(/^to /, '')) : verb;
}
