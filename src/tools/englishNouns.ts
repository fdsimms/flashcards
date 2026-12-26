import { pluralOf, presentParticiple } from './englishVerbs';
import { nounFacts } from './nounFacts';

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

/** Words for calling someone, which can't be talked about: "Thank you, sir!", never "I miss the sir". "You" is neither. */
const FOR_CALLING = /^(?:sir|madam|ma'am|miss|mister|mr|mrs|ms|you)\.?$/i;

/** The article before the slot that a noun's own words replace. */
const DETERMINER = /(\b(?:a|the|any) )?\{\}/i;

/** Countries whose names take "the" ("I'm from the United States."), and the future, which nobody says without it. */
const WITH_THE = /^(?:United (?:States|Kingdom|Arab Emirates)|Netherlands|Philippines|Czech Republic|U\.?S\.?A?\.?|U\.?K\.?|future)$/i;
const named = (noun: string): string => (WITH_THE.test(noun) ? `the ${noun}` : noun);

const article = (phrase: string): string => (/^(?:hour|honest|honou?r)|^(?!uni|use|usu|eu|one\b)[aeiou]/i.test(phrase) ? `an ${phrase}` : `a ${phrase}`);

/** A verb that says something about the slot in the singular ("Where is the {}?", "{} makes me happy", "the {} that's on the table"), which a plural can't follow. */
const SINGULAR = /(?:\b(?:is|does)\b|'s)(?: not)?(?: \w+)?(?: the)? \{\}|\{\} (?:is|makes|that's)\b|\bis that \{\}|\bthis \{\}/i;

/** A sentence that makes no sense about a country or a city: it doesn't open or close, and nobody has lost it. */
const NOT_A_NAME = /^What time does the \{\} |^I'm looking for |^The \{\} I like\b/;

/** Whether the English puts "last" before a time the noun alone doesn't say: "Since last week.", but "Since Monday." The answer has to say it too (`FramePattern.last`). */
export const addsLast = (template: string, kind: EnglishNoun | undefined): boolean => /^Since \{\}/.test(template) && kind === 'count';

/** How many the answer's form of a noun says there are (`nounPhrase`). */
export type NounNumber = 'one' | 'many' | 'either';

/**
 * The words that replace a template's article and slot for a noun, or undefined when this noun can't be said there
 * without bad English. `noun` is the first sense of its meaning, `people` whether it names a person or a place (which
 * a bare slot says as "the doctor", where a thing is said in the plural: "I like mangoes"). `number` is what the answer
 * says of it: `one` where the language's sentence takes a singular form ("Lubię telefon" is "I like the phone": asked as
 * "I like phones", a learner who answers with the plural is right and shown as wrong), `many` where it takes the plural,
 * and `either` where the language's noun doesn't say (Thai, Japanese).
 */
export function nounPhrase(template: string, noun: string, kind: EnglishNoun, people: boolean, number: NounNumber): string | undefined {
  const found = template.match(DETERMINER);
  if (!found) return undefined;
  if (kind === 'name' && NOT_A_NAME.test(template)) return undefined;
  const determiner = found[1]?.trim().toLowerCase();
  const before = template.slice(0, found.index);
  if (people && FOR_CALLING.test(noun) && (!/, $/.test(before) || /^you$/i.test(noun))) return undefined;
  const several = () => (kind === 'count' || kind === 'group' ? pluralOf(noun) : noun);
  // "Two {}, please."
  if (number === 'many') return kind === 'count' ? pluralOf(noun) : undefined;
  if (kind === 'plural' && SINGULAR.test(template)) return undefined;
  // A word asked about is said as it is: 'What does "mango" mean?'
  if (/"$/.test(before)) return noun;
  if (determiner === 'a') {
    if (kind === 'group' && /\b(?:I'm|You're|You are) $/.test(before)) return undefined;
    return kind === 'count' || kind === 'group' ? article(noun) : undefined;
  }
  const counted = kind === 'count' || kind === 'group';
  if (determiner === 'any') return kind === 'name' ? undefined : number === 'one' && counted ? article(noun) : `any ${several()}`;
  if (determiner === 'the') return kind === 'name' ? named(noun) : `the ${noun}`;
  // "I have a new phone.", "Do you want the new phone?"
  if (/\ba new $/.test(before)) return counted ? noun : undefined;
  if (/\bthe new $/.test(before)) return kind === 'name' ? undefined : noun;
  // "Is this a mango?", "This is not a mango." Before the next line, which leaves the article off ("Whose mango is it?", "I'll take this mango").
  if (/\b(?:Is this|This is(?: not)?) $/.test(before) && counted) return article(noun);
  // Nor does "my": "This is my sister.", "I'm calling my brother."
  if (/\b(?:this|that|whose|(?:my|your|our|his)(?: favorite)?) $/i.test(before)) return kind === 'name' || kind === 'plural' ? undefined : noun;
  if (/\bkinds of $/i.test(before)) return kind === 'name' ? undefined : several();
  if (/\bkind of $/i.test(before)) return kind === 'name' ? undefined : noun;
  // A time: "Last week.", "Since last week.", "Since Monday."
  if (/^Last $/.test(before)) return kind === 'count' || (kind === 'name' && !/^(?:yesterday|today|tomorrow|tonight|now)$/i.test(noun)) ? noun : undefined;
  if (/^Since $/.test(before)) return kind === 'name' ? noun : addsLast(template, kind) ? `last ${noun}` : undefined;
  // "See you Monday.", never "See you week."
  if (/^See you $/.test(before)) return kind === 'name' ? noun : undefined;
  // Where someone is from: a country or a city, never "I'm from the bank."
  if (/\b(?:I'm|Are you) from $/.test(before)) return kind === 'name' ? named(noun) : undefined;
  // Calling someone: "Thank you, doctor!"
  if (/, $/.test(before)) return noun;
  if (kind === 'name' || kind === 'mass') return named(noun);
  // "There's no phone.": "is" takes one of them, whatever the language says.
  if (/\bThere's no $/i.test(before)) return noun;
  // "I miss my mother", not "the mother", and "He's proud of his wife".
  if (people && nounFacts(noun)?.has('mine')) return `${/^He\b/.test(template) ? 'his' : 'my'} ${noun}`;
  if (people && kind === 'plural') return noun;
  if (people || /^\{\} (?:is|makes)\b/.test(template)) return `the ${noun}`;
  if (number !== 'one') return several();
  // "No phone, please.", "I'd like a sandwich too.", "I'm afraid of the dog."
  if (/\bno $/i.test(before)) return noun;
  return /\b(?:I'd like|I wish you) $/.test(before) ? article(noun) : `the ${noun}`;
}

/** An activity said as a verb ("to swim") after a preposition: "I'm sick of swimming.", never "sick of to swim". */
export function afterPreposition(template: string, verb: string): string {
  return /\b(?:of|in|on|about) \{\}/.test(template) ? presentParticiple(verb.replace(/^to /, '')) : verb;
}
