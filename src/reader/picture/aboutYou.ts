// What somebody at the bar has understood of the learner, in words: a label beside each on the strip during the talk, and a
// sentence each in How it went. A word or a drawing alone didn't say what they'd taken it for. Pure, so it's tested.
import { they, upper, type Evening, type Heard } from './meeting';
import type { Meeting } from './strangers';

/** Over what they've understood so far, where there's room for it, and for VoiceOver. */
export function heardTitle(now: Evening, m: Meeting): string {
  const name = now.known.has('name') ? m.name : undefined;
  return m.back ? `What ${name ?? they(m).they} remembers about you` : `What ${name ? `${name} knows` : 'they know'} about you`;
}
/** One of those by its label: "Pet: a horse". */
export const heardLabel = ({ about, what }: Pick<Heard, 'about' | 'what'>): string => `${upper(about)}: ${what}`;

/** The ones that read well put together here, for a server that doesn't send the sentence, and for one kept from before. */
const SAID: Partial<Record<string, (what: string) => string>> = {
  name: (what) => `Your name is ${what}.`,
  from: (what) => `You're from ${what}.`,
};
/**
 * One of them as a sentence to the learner: "You have a dog." The owner's choice, 2 January 2027, from a mock, over a label on
 * each after the talk too: a sentence says what was understood with nothing to work out.
 */
export const heardSaid = (heard: Pick<Heard, 'about' | 'what' | 'said'>): string => heard.said ?? SAID[heard.about]?.(heard.what) ?? `${heardLabel(heard)}.`;
