// Spot the difference (docs/read-and-listen/architecture.md, Situations, "Spot the difference"): the learner and the
// language's friend each have a picture of the same place, a few things in them aren't the same, and the learner finds which
// by asking about the friend's. What's different, what's been said of it and what counts as found are worked out here, never
// by Claude, who is never told the learner's picture. Pure, so it's tested; nothing here grades a card.
import type { SituationFeedback } from '../api';
import { linesRight } from '../notMistake';
import type { Chat } from '../situations';
import { asSent, factOf, factsOf, holding, noneOf, readThings, statesAt, toSay, wornFact, type Change, type Placed } from './picture';
import { asWorn, canBe, COLORS, isThing, RELATIONS, THINGS, wordFor, wornIn, unusual, type Garment, type ThingId, type WornId } from './things';

export interface Differences {
  game: 'differ';
  /** The learner's picture. */
  things: Placed[];
  /** The friend's. */
  theirs: Placed[];
  /** What the learner has said is different and is. */
  found: ThingId[];
}

/** One thing that isn't the same in the two, and in what way. */
export interface Difference {
  thing: ThingId;
  what: 'missing' | 'where' | 'state' | 'color' | 'wear';
  /** Which of the things somebody has on is another color. */
  garment?: Garment;
}

/** As many as there are to find. */
export const TO_FIND = 3;

// ==== making one ====

/** The friend's picture for the learner's `mine`, with `TO_FIND` things changed; null when it hasn't enough that can be. */
export function makeTheirs(mine: readonly Placed[], random: () => number = Math.random): Placed[] | null {
  let theirs = [...mine];
  const done = new Map<ThingId, Difference['what']>();
  while (done.size < TO_FIND) {
    const can = theirs.filter((p) => !done.has(p.thing)).flatMap((p) => changesTo(p, theirs, done));
    const kinds = new Set(done.values());
    // A different kind of change each time while there is one. Only one thing is missing, and only one has moved.
    const fresh = can.filter((x) => !kinds.has(x.what));
    const from = fresh.length ? fresh : can.filter((x) => x.what === 'state' || x.what === 'color' || x.what === 'wear');
    if (!from.length) return null;
    // Which way first, then which thing: one with three other places to be is no likelier to have moved.
    const ways = [...new Set(from.map((x) => x.what))];
    const what = ways[Math.floor(random() * ways.length)]!;
    const of = from.filter((x) => x.what === what);
    const { thing, next } = of[Math.floor(random() * of.length)]!;
    theirs = theirs.flatMap((p) => (p.thing === thing ? next ?? [] : p));
    done.set(thing, what);
  }
  // Three colors would be three of the same to find.
  return new Set(done.values()).size > 1 ? theirs : null;
}

/** Everything one thing could be instead. */
function changesTo(p: Placed, things: readonly Placed[], done: ReadonlyMap<ThingId, unknown>): (Difference & { next: Placed | null })[] {
  const { thing, state, color, place, of } = p, { fixed } = THINGS[thing];
  const looks = [
    ...(state ? statesAt(thing, place, of).filter((s) => s !== state).map((s) => ({ thing, what: 'state' as const, next: { ...p, state: s } })) : []),
    ...(color ? unusual(thing).filter((c) => c !== color).map((c) => ({ thing, what: 'color' as const, next: { ...p, color: c } })) : []),
    ...wornIn(p.wear).flatMap((garment) => COLORS.filter((c) => !Object.values(p.wear!).includes(c)).map((c) => ({ thing, what: 'wear' as const, garment, next: { ...p, wear: { ...p.wear, [garment]: c } } }))),
  ];
  // Something something else is on stays where it is, or that would be a second thing to find.
  if (fixed || holding(things, thing)) return looks;
  const free = things.flatMap((h) => RELATIONS.filter((r) => canBe(thing, r, h.thing) && (THINGS[h.thing].fixed || h.thing === 'basket') && !(r === place && h.thing === of)
    // What has changed already is found by asking about it alone.
    && !done.has(h.thing) && things.filter((x) => x.of === h.thing && x.place === r).length < (h.thing === 'basket' || h.thing === 'chair' ? 1 : 2)
    && (!state || statesAt(thing, r, h.thing).includes(state))).map((r) => ({ thing, what: 'where' as const, next: { ...p, place: r, of: h.thing } })));
  return [...looks, ...free, { thing, what: 'missing', next: null }];
}

/** The two pictures: `make` gives the learner's, and another when nothing much in one can be different. */
export function makeDifferences(make: () => Placed[], random: () => number = Math.random): Differences {
  for (;;) {
    const things = make(), theirs = makeTheirs(things, random);
    if (theirs) return { game: 'differ', things, theirs, found: [] };
  }
}

// ==== finding them ====

/** What isn't the same in the two, in the order of the learner's picture. */
export function differencesIn({ things, theirs }: Pick<Differences, 'things' | 'theirs'>): Difference[] {
  return things.flatMap((p): Difference[] => {
    const t = theirs.find((x) => x.thing === p.thing);
    const garment = wornIn(p.wear).find((g) => t?.wear?.[g] !== p.wear![g]);
    const what = !t ? 'missing' : t.place !== p.place || t.of !== p.of ? 'where' : t.state !== p.state ? 'state' : t.color !== p.color ? 'color' : garment ? 'wear' : null;
    return what ? [{ thing: p.thing, what, ...(what === 'wear' ? { garment } : {}) }] : [];
  });
}

type Lines = Pick<Chat, 'lines'>;

/** What the friend's lines have said of a thing in their picture. */
const saidOf = (chat: Lines, thing: ThingId) => chat.lines.flatMap((l) => (l.speaker === 'them' ? l.turn.draw ?? [] : [])).filter((c) => c.thing === thing);

/** Whether the friend has said how it is in theirs, so finding it isn't a guess. */
const isSaid = (chat: Lines, { thing, what, garment }: Difference) => saidOf(chat, thing).some((c) => (what === 'wear' ? (c.garment === garment ? c.color : undefined) : c.garment ? undefined : what === 'missing' ? c.gone : what === 'where' ? c.place : c[what]) !== undefined);

/** What's been found, leaving out any whose answer was taken back by going back a line. */
export function foundBy(chat: Lines, pictures: Differences): ThingId[] {
  const real = differencesIn(pictures);
  return pictures.found.filter((id) => real.some((d) => d.thing === id && isSaid(chat, d)));
}

/**
 * The learner says a thing is different in the friend's picture: `found` when it is and the friend has said so, else
 * why not, and whether there's more to `ask` about it. Nothing the friend hasn't said is given away but that. One thing that
 * somebody has on can be picked by itself, and is only that.
 */
export function claim(chat: Lines, pictures: Differences, point: ThingId | WornId, name: string): { found: ThingId[] } | { note: string; ask: boolean } {
  const worn = asWorn(point), thing = worn?.who ?? (point as ThingId);
  const it = differencesIn(pictures).find((d) => d.thing === thing && (!worn || d.garment === worn.garment));
  const { english, many } = wordFor(worn?.garment ?? thing), about = (c: Change) => !worn || c.garment === worn.garment;
  if (it && isSaid(chat, it)) return { found: [...new Set([...foundBy(chat, pictures), thing])] };
  if (!saidOf(chat, thing).some(about)) return { note: `Ask ${name} about the ${english} first.`, ask: true };
  if (it) return { note: `Ask ${name} more about the ${english}.`, ask: true };
  return { note: `The ${english} ${many ? 'are' : 'is'} the same in both.`, ask: false };
}

// ==== what the server is sent ====

/** What a turn is sent: the friend's picture and what's been found, and nothing of the learner's. */
export const differingSent = (chat: Lines, pictures: Differences) => ({
  things: differencesIn(pictures).length,
  drawing: asSent(pictures.theirs),
  found: foundBy(chat, pictures),
});

/** What wasn't found, as it is in the friend's picture: "The cat is sitting under the table." */
export function notFound(chat: Lines, pictures: Differences): { thing: ThingId; said: string }[] {
  const found = foundBy(chat, pictures);
  return differencesIn(pictures).filter((d) => !found.includes(d.thing)).map(({ thing, garment }) => {
    const t = pictures.theirs.find((p) => p.thing === thing);
    return { thing, said: !t ? noneOf(thing) : (garment && wornFact(t, [garment])) ?? factOf(t) };
  });
}

/** What the feedback is sent besides: what the friend's picture shows, and what wasn't found. */
export const differingAnswer = (chat: Lines, pictures: Differences) => ({ shows: toSay(pictures.theirs).flatMap((p) => factsOf(p)), off: notFound(chat, pictures).map((n) => n.said) });

/** How a finished one went: what was found, and the learner's lines. */
export const howSpotted = (chat: Lines, pictures: Differences, feedback: Pick<SituationFeedback, 'lines'>) => ({ found: foundBy(chat, pictures).length, of: differencesIn(pictures).length, right: linesRight(feedback), lines: feedback.lines.length });

/** A saved one, or undefined when it isn't one. */
export function readDiffering(v: unknown): Differences | undefined {
  const r = v as Partial<Record<keyof Differences, unknown>> | null | undefined;
  const things = readThings(r?.things), theirs = readThings(r?.theirs);
  return things && theirs && Array.isArray(r?.found) ? { game: 'differ', things, theirs, found: r.found.filter(isThing) } : undefined;
}
