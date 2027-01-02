// Moving day (docs/read-and-listen/architecture.md, Situations, "Moving day"): the learner's things wait outside a new room,
// and the language's friend carries in the one they name, to where they say. What there is to carry, how much room each place
// has and which place words were used are worked out here, never by Claude. Pure, so it's tested; nothing here grades a card.
import type { SituationFeedback } from '../api';
import { linesRight } from '../notMistake';
import type { Chat } from '../situations';
import { arranged } from './layout';
import { asSent, factOf, readThings, withChanges, type Change, type Placed } from './picture';
import { canBe, RELATIONS, THINGS, unusual, type KnownWord, type Relation, type ThingId } from './things';

/** What a chat keeps of the room; where things are now is worked out from the friend's lines. */
export interface MovingDay {
  game: 'move';
  /** The room before anything is carried in. */
  things: Placed[];
  /** What there is to carry in, in any order: which is next is the learner's to say. */
  carried: Placed[];
  /** How many go in before the cat is in the way: from then on, it's asleep in the first place the learner names that it could have gone to. */
  cat: number;
}

/** As many things as there are to carry in. */
export const TO_CARRY = 4;
/** The place words to use, all of which the room has somewhere for. */
export const PLACE_WORDS = RELATIONS;

// ==== making one ====

/** Each pair has both an on and an under, and the basket or the box is what there is to put something in. */
const FURNITURE: readonly (readonly ThingId[])[] = [['bed', 'table'], ['bed', 'chair'], ['table', 'chair'], ['sofa', 'table'], ['sofa', 'chair']];
const ON_THE_WALL: readonly ThingId[] = ['window', 'tv', 'door', 'clock', 'mirror', 'painting'];
const TO_HOLD: readonly ThingId[] = ['basket', 'box'];
const CARRY: readonly ThingId[] = ['shoes', 'hat', 'pillow', 'flowers', 'book', 'gift', 'bag', 'shirt', 'lamp', 'backpack', 'ball', 'doll', 'newspaper', 'computer', 'alarmclock', 'telephone', 'suitcase', 'violin', 'towel', 'pot', 'bottle', 'broom', 'trashcan', 'wallet'];
/** How many of the things have a color that isn't their usual one, in the room and out of it. */
const COLORED = .5;
/** The most of them that are words the learner knows: every one has to be named, so one they don't know is one to ask about. */
const KNOWN = 3;
/** How often something else in the room, or a color, is a word they don't know, besides. */
const ALSO_NEW = .15;

/** A room and what's carried into it: mostly words the learner knows, the ones they've missed (`owed`) first, and one or two that are new. */
export function makeRoom(known: ReadonlySet<KnownWord>, owed: ReadonlySet<ThingId> = new Set(), random: () => number = Math.random): MovingDay {
  const mixed = <T>(xs: readonly T[]): T[] => xs.map((x) => ({ x, at: random() })).sort((a, b) => a.at - b.at).map(({ x }) => x);
  const count = (pair: readonly ThingId[]) => pair.filter((id) => known.has(id)).length;
  const furniture = mixed(FURNITURE).sort((a, b) => count(b) - count(a))[0]!;
  const rank = (id: ThingId) => (owed.has(id) ? 0 : known.has(id) ? 1 : 2);
  const best = mixed(CARRY).sort((a, b) => rank(a) - rank(b));
  const others = best.filter((id) => rank(id) === 2);
  const first = best.filter((id) => rank(id) < 2).slice(0, others.length ? KNOWN : TO_CARRY);
  const carried = mixed([...first, ...others].slice(0, TO_CARRY));
  /** A word they know, where there is one, or a new one now and then, and always when everything to carry is known. */
  const mostly = <T extends KnownWord>(from: readonly T[]): T => {
    const all = mixed(from), news = all.filter((id) => !known.has(id)), olds = all.filter((id) => known.has(id));
    return (random() < ALSO_NEW ? news[0] : olds[0]) ?? all[0]!;
  };
  const wall = (carried.every((id) => known.has(id)) ? mixed(ON_THE_WALL).find((id) => !known.has(id)) : undefined) ?? mostly(ON_THE_WALL);
  const look = (thing: ThingId): Placed => ({ thing, ...(thing === 'door' ? { state: 'closed' } : {}), ...(random() < COLORED ? { color: mostly(unusual(thing)) } : {}) });
  const ground = (thing: 'wall' | 'floor', not?: string): Placed => ({ thing, color: mostly(unusual(thing).filter((c) => c !== not)) });
  const painted = ground('wall'), things = [...[...furniture, wall, mostly(TO_HOLD)].map(look), painted, ground('floor', painted.color)];
  return {
    game: 'move',
    things: arranged(things, random) ?? things,
    carried: carried.map(look),
    cat: 1 + Math.floor(random() * (TO_CARRY - 2)),
  };
}

// ==== the room as it's filled ====

type Lines = Pick<Chat, 'lines'>;

const putBy = (chat: Lines): Change[] => chat.lines.flatMap((l) => (l.speaker === 'them' ? l.turn.draw ?? [] : []));

/** The room now, with what's been carried in where it was put. */
export const roomNow = (chat: Lines, day: MovingDay): Placed[] => putBy(chat).reduce<Placed[]>((room, change) => {
  // The line says only where it goes; how it looks came in with it.
  const look = room.some((p) => p.thing === change.thing) ? undefined : day.carried.find((p) => p.thing === change.thing);
  return withChanges(room, [look?.color ? { color: look.color, ...change } : change]);
}, day.things);

/** What isn't in the room yet. */
export const stillToCarry = (room: readonly Placed[], day: MovingDay): Placed[] => day.carried.filter((c) => !room.some((p) => p.thing === c.thing));

/** The place words the learner has had something put with. A place that was taken counts too: the cat is put there, or something was before it. */
export function wordsUsed(chat: Lines): ReadonlySet<Relation> {
  return new Set(putBy(chat).flatMap(({ place }) => (place && place !== 'floor' ? [place] : [])));
}

const CAT = 'cat', ASLEEP = 'sleeping';
/** Where only one thing fits; anywhere else takes three. */
const SMALL: ReadonlySet<ThingId> = new Set(['basket', 'box', 'chair']);
const roomFor = (of: ThingId) => (SMALL.has(of) ? 1 : 3);

/** The places with no room for `thing`: as much there as fits, or a sleeping cat. */
export const fullFor = (thing: ThingId, room: readonly Placed[]): { place: Relation; of: ThingId }[] =>
  room.flatMap((r) => PLACE_WORDS.filter((place) => {
    const there = room.filter((p) => p.place === place && p.of === r.thing && p.thing !== thing);
    return canBe(thing, place, r.thing) && (there.length >= roomFor(r.thing) || there.some((p) => p.thing === CAT && p.state === ASLEEP));
  }).map((place) => ({ place, of: r.thing })));

/** The places with no room for one or another of `things`. */
const fullForAny = (things: readonly Placed[], room: readonly Placed[]) =>
  things.flatMap((t) => fullFor(t.thing, room)).filter((f, i, all) => all.findIndex((g) => g.place === f.place && g.of === f.of) === i);

/** What a turn is sent: all of it, since the friend is there too. */
export function movingSent(chat: Lines, day: MovingDay) {
  const room = roomNow(chat, day);
  const left = stillToCarry(room, day);
  const at = day.carried.length - left.length;
  return {
    things: day.carried.length,
    drawing: asSent(room),
    carrying: asSent(left),
    full: fullForAny(left, room),
    cat: at >= day.cat && !room.some((p) => p.thing === CAT),
  };
}

// ==== how it went ====

/** How a finished one went: the place words used, and the learner's lines. */
export const howMoved = (chat: Lines, feedback: Pick<SituationFeedback, 'lines'>) => ({ used: wordsUsed(chat).size, of: PLACE_WORDS.length, right: linesRight(feedback), lines: feedback.lines.length });

/** For each place word that wasn't used, something it could have been used to say. */
export function couldSay(chat: Lines, day: MovingDay): { word: Relation; said: string }[] {
  const used = wordsUsed(chat);
  return PLACE_WORDS.filter((w) => !used.has(w)).flatMap((word, i) => {
    const thing = day.carried[i % day.carried.length]!.thing;
    const of = day.things.find((p) => canBe(thing, word, p.thing))?.thing;
    return of ? [{ word, said: `Put the ${THINGS[thing].english} ${word} the ${THINGS[of].english}.` }] : [];
  });
}

/** What the feedback is sent besides: where everything ended up, and what could have been said with the place words not used. */
export function movingAnswer(chat: Lines, day: MovingDay) {
  const room = roomNow(chat, day);
  return { shows: day.carried.flatMap((c) => room.find((p) => p.thing === c.thing) ?? []).map((p) => factOf(p, 'floor')), off: couldSay(chat, day).map((c) => c.said) };
}

/** A saved one, or undefined when it isn't one. */
export function readMoving(v: unknown): MovingDay | undefined {
  const r = v as Partial<Record<keyof MovingDay, unknown>> | null | undefined;
  const things = readThings(r?.things), carried = readThings(r?.carried);
  return things && carried && Number.isInteger(r?.cat) ? { game: 'move', things, carried, cat: r!.cat as number } : undefined;
}
