import type { Language } from '../reader/api';
import { askedAdjective } from './adjectiveDrills';
import { adjectiveLine, withoutNoun } from './adjectiveRows';
import { formLead, spokenPerson, taughtName } from './formAsk';
import { isAdjectives, isCaseForm, lineKey } from './lessonKeys';
import type { TenseQuestion, TenseVerb } from './tenseCards';
import { groupedTenses, groupOf, groupTyped, lessonOf, tenseGroups } from './verbGroups';
import type { VerbGroup } from './verbRules';

/** Fewer letters than this in common, and two forms are told apart whole. */
const MIN_SHARED = 2;

/**
 * What a wrong answer mixed up, where it's another group's form: "You used the -ir ending. barrer is an -er verb: -emos,
 * not -imos." Or for a noun, "You used the ending for people and animals. papier is a thing: -u, not -a.", and "ptaka is the
 * accusative." where it's in a case taught already. Undefined for any other mistake. `key` is the form asked, as Forms names it ("present · nosotros").
 */
export function groupMiss(language: Language, verb: Pick<TenseVerb, 'entry' | 'forms'>, key: string, answer: string, typed: string): string | undefined {
  const tense = lessonOf(language, key);
  if (isCaseForm(tense)) return nounMiss(language, verb, tense, answer, typed);
  const label = key.slice(`${tense} · `.length);
  const given = strip(language, tense, label, typed);
  const own = groupOf(language, tense, verb);
  const used = own && groupTyped(language, tense, verb, label, given);
  if (!own?.name || !used) return undefined;
  const right = strip(language, tense, label, answer);
  if (given === right) return undefined;
  const [now, not] = own.change || used.change || isAdjectives(tense) ? [right, given] : apart(right, given);
  const is = `${verb.entry} is ${own.one}: ${now}, not ${not}.`;
  // Pensar with -ar endings has the right ones: it's the change that was left out.
  if (own.change && !used.change) return is;
  if (used.ending) return `You used the ${used.ending} ${/ (and|or) /.test(used.ending) ? 'endings' : 'ending'}. ${is}`;
  return used.name ? `You used the pattern for ${used.name}. ${is}` : is;
}

/**
 * The same for an adjectives card: its question's key isn't the lesson's, and Norwegian asks a phrase, where the adjective is the
 * middle word. Undefined in the languages taught a case at a time, and for "the big ...", where every adjective ends in -e.
 */
export function adjectiveMiss(language: Language, words: readonly TenseVerb[], q: Pick<TenseQuestion, 'key' | 'noteId' | 'answers'>, typed: string): string | undefined {
  const asked = askedAdjective(language, q);
  const adjective = asked && words.find((w) => w.noteId === asked.noteId);
  if (!adjective) return undefined;
  if (language !== 'nb') return groupMiss(language, adjective, lineKey(asked.tense, adjectiveLine(language, q.key)!.label), q.answers[0], typed);
  const [, rung, number] = q.key.split('|');
  const [said, given] = [q.answers[0], typed.trim().toLocaleLowerCase()].map((text) => text.split(/\s+/));
  const label = rung !== 'indefinite' ? undefined : number === 'plural' ? 'to biler' : said[0] === 'et' ? 'et hus' : undefined;
  return label && said.length === given.length ? groupMiss(language, adjective, lineKey(asked.tense, label), said[1], given[1]) : undefined;
}

/** Two forms by the endings they differ in, or whole where they have too little in common or one is the other with more on it. */
function apart(right: string, given: string): [string, string] {
  let shared = 0;
  while (shared < right.length && shared < given.length && right[shared] === given[shared]) shared++;
  return shared < MIN_SHARED || shared === right.length || shared === given.length ? [right, given] : [`-${right.slice(shared)}`, `-${given.slice(shared)}`];
}

function nounMiss(language: Language, noun: Pick<TenseVerb, 'entry' | 'forms'>, tense: string, answer: string, typed: string): string | undefined {
  const own = groupOf(language, tense, noun);
  if (!own) return undefined;
  const [right, given] = [strip(language, tense, tense, answer), strip(language, tense, tense, typed)];
  const word = noun.forms.find((f) => f.key === 'nominative · singular')?.answers[0] ?? noun.entry;
  const bare = word.toLocaleLowerCase();
  if (given === right) return undefined;
  if (right === bare) return `${word} stays the same.`;
  const known = given === bare ? [] : knownCases(language, noun, tense, given);
  if (known.length) return `${given} is the ${known.join(' and the ')}.`;
  const used = groupTyped(language, tense, noun, tense, given);
  if (given !== bare && !used) return undefined;
  const [now, not] = own.change || used?.change ? [right, given] : endings(bare, right, given);
  const is = `${word} ${own.one ? `is ${own.one}:` : 'takes'} ${now}, not ${not}.`;
  if (given === bare) return `You left it as it is. ${is}`;
  const called = used && usedEnding(language, tense, own, used, given);
  return called ? `You used ${called}. ${is}` : is;
}

/** Which of the cases taught before this one a noun's form is in, those of the same number where there are any: "genitive", "accusative plural". */
function knownCases(language: Language, noun: Pick<TenseVerb, 'forms'>, tense: string, given: string): string[] {
  const order = groupedTenses(language).filter(isCaseForm);
  const keys = order.slice(0, order.indexOf(tense)).filter((key) => noun.forms.some((f) => f.key === key && f.answers.some((a) => a.toLocaleLowerCase() === given)));
  const number = tense.split(' · ')[1];
  const same = keys.filter((key) => key.endsWith(number));
  // In a plural's lesson the singular is said, or "the genitive" would be the case it asked for.
  return (same.length ? same : keys).map((key) => (number === 'plural' ? key.replace(' · ', ' ') : taughtName(language, key)));
}

/** What the ending typed is called, by the first group taught that has it: "the -ów ending", "the ending for people and animals". Undefined where the noun's own group has it too. */
function usedEnding(language: Language, tense: string, own: VerbGroup, used: VerbGroup, given: string): string | undefined {
  if (used.change) return own.change ? undefined : `the pattern for ${used.name}`;
  if (own.change) return undefined;
  const has = (g: VerbGroup) => !!g.ending && given.endsWith(g.ending.slice(1));
  const group = tenseGroups(language, tense).find((g) => g !== own && (g === used || has(g))) ?? used;
  if (has(group)) return group.ending === own.ending ? undefined : `the ${group.ending} ending`;
  return group.used ?? `the ending for ${group.name}`;
}

/** A noun's two forms by their endings, or whole where the word itself is different in one or one has no ending. */
function endings(noun: string, right: string, given: string): [string, string] {
  const stem = noun.replace(/ς$/, '').replace(/[aeoаяоеьйαηοιεάήόίέ]$/, '');
  return [right, given].every((form) => form.startsWith(stem) && form.length > stem.length) ? [`-${right.slice(stem.length)}`, `-${given.slice(stem.length)}`] : [right, given];
}

/** What was typed without the person or the word before the blank ("yo", "θα"). */
function strip(language: Language, tense: string, label: string, text: string): string {
  let form = text.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
  for (const printed of [spokenPerson(label), formLead(language, tense)]) if (printed && form.startsWith(`${printed.toLocaleLowerCase()} `)) form = form.slice(printed.length + 1);
  return withoutNoun(tense, label, form);
}
