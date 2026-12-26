/**
 * Norwegian's word order around a frame's gap, and who seg is. A verb's note gives it in the order of a plain sentence with nobody
 * in it: "legger seg", "lager mat", "står opp". What a sentence has besides can go between those words ("Nå står jeg opp", "Jeg laget
 * ikke mat i går"), the thing it's done to goes before a word like opp and after one like etter ("ta det med", "lete etter det"), and
 * seg is meg, deg or oss when the sentence is about me, you or us. So a pattern is written with one gap ("Jeg _ ikke i går"), and this
 * puts the words where they go. Pure, so it's tested.
 */
export interface Parts { before: string; slot: string; after: string }

/** Seg for whoever does it. Man, han, hun and de keep it. */
const SELF: Readonly<Record<string, string>> = { jeg: 'meg', du: 'deg', vi: 'oss', man: 'seg', han: 'seg', hun: 'seg', de: 'seg' };
/** Said straight after the verb and its subject: legger meg ikke, har det ikke gøy. */
const LIGHT = /^(?:meg|deg|seg|oss|det)$/;
/** Words that go before the rest of the verb: Jeg lager fortsatt mat. */
const BETWEEN = /^(?:ikke|også|fortsatt|allerede|ofte|alltid|aldri|nettopp|snart)$/;
/** Words that come after what the verb is done to (ta det med, slå det opp). Any other word is before it (vente på det). */
const PARTICLE = /^(?:opp|ned|ut|inn|bort|tilbake|fram|frem|hjem|igjen|med|sammen|av gårde)$/;
/** Verbs whose på and av come after it too: slå det på, ha det på seg. */
const TURNS = /^(?:sl|skru|ta|kle|sett|satt|ha|prøv|legg|la$)/;

const wordsOf = (text: string): string[] => text.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);

/** Who the gap's verb is done by: the subject closest before it, or the one after it (Legger du deg?). A command is to you. */
const doer = (before: string, after: string): string =>
  [...wordsOf(before).reverse(), ...wordsOf(after)].find((w) => w in SELF) ?? 'du';

/** Whether "it" goes before the verb's other words. */
const splitsAround = (verb: string, rest: readonly string[]): boolean =>
  PARTICLE.test(rest[0]) || (/^(?:på|av)$/.test(rest[0]) && TURNS.test(verb));

/** A sentence's three parts with the verb's own words where Norwegian puts them. `finite`: the gap's form goes with a subject, not after a helper. */
export function norwegianOrder({ before, slot, after }: Parts, finite: boolean): Parts {
  const [verb, ...rest] = slot.split(' ').map((w) => (w === 'seg' ? SELF[doer(before, after)] : w));
  if (!rest.length) return { before, slot, after };
  const [, said, end] = /^([^,.;:!?]*)(.*)$/s.exec(after)!;
  const between = said.split(' ').filter(Boolean);
  const subject = finite && (between[0] ?? '') in SELF ? between.splice(0, 1) : [];
  const it = /^(?:det|ham)$/.test(between[0] ?? '') ? between.splice(0, 1) : [];
  const adverbs: string[] = [];
  while (finite && between.length && BETWEEN.test(between[0])) adverbs.push(between.shift()!);
  const light = LIGHT.test(rest[0]) ? rest.splice(0, 1) : [];
  const own = !rest.length ? it : splitsAround(verb, rest) ? [...it, ...adverbs.splice(0), ...rest] : [...adverbs.splice(0), ...rest, ...it];
  return { before, slot: verb, after: `${[...subject, ...light, ...own, ...adverbs, ...between].map((w) => ` ${w}`).join('')}${end}` };
}
