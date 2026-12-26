import type { Language } from '../reader/api';
import { formLead, spokenPerson } from './formAsk';
import { groupOf as tenseOf, type TenseVerb } from './tenseCards';
import { groupOf, groupTyped } from './verbGroups';

/** Fewer letters than this in common, and two forms are told apart whole. */
const MIN_SHARED = 2;

/**
 * What a wrong answer mixed up, where it's another group's form: "You used the -ir ending. barrer is an -er verb: -emos,
 * not -imos." Undefined for any other mistake. `key` is the form asked, as Forms names it ("present · nosotros").
 */
export function groupMiss(language: Language, verb: Pick<TenseVerb, 'entry' | 'forms'>, key: string, answer: string, typed: string): string | undefined {
  const tense = tenseOf(key);
  const label = key.slice(`${tense} · `.length);
  const given = strip(language, tense, label, typed);
  const own = groupOf(language, tense, verb);
  const used = own && groupTyped(language, tense, verb, label, given);
  if (!own?.name || !used) return undefined;
  const right = strip(language, tense, label, answer);
  let shared = 0;
  while (shared < right.length && shared < given.length && right[shared] === given[shared]) shared++;
  const parts = own.change || used.change || shared < MIN_SHARED || shared === right.length || shared === given.length ? [right, given] : [`-${right.slice(shared)}`, `-${given.slice(shared)}`];
  const is = `${verb.entry} is ${own.one}: ${parts[0]}, not ${parts[1]}.`;
  // Pensar with -ar endings has the right ones: it's the change that was left out.
  if (own.change && !used.change) return is;
  if (used.ending) return `You used the ${used.ending} ${/ (and|or) /.test(used.ending) ? 'endings' : 'ending'}. ${is}`;
  return used.name ? `You used the pattern for ${used.name}. ${is}` : is;
}

/** What was typed without the person or the word before the blank ("yo", "θα"). */
function strip(language: Language, tense: string, label: string, text: string): string {
  let form = text.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
  for (const printed of [spokenPerson(label), formLead(language, tense)]) if (printed && form.startsWith(`${printed.toLocaleLowerCase()} `)) form = form.slice(printed.length + 1);
  return form;
}
