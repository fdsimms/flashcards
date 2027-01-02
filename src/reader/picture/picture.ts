// A picture to describe in Situations (docs/read-and-listen/architecture.md, Situations, "Describing a picture"): only
// the learner sees it, and the language's friend draws it from what they're told. A picture is a list of things and
// where they are, so what's right about the friend's drawing is worked out here, never by Claude. Pure, so it's
// tested; nothing here grades a card.
import type { Language, SituationFeedback } from '../api';
import { friendRoles } from '../justTalk';
import { linesRight } from '../notMistake';
import type { Chat } from '../situations';
import { canBe, COLORS, isThing, RELATIONS, THING_IDS, THINGS, type Look, type Relation, type ThingId } from './things';

/** A thing in a picture. One of each at most, so a sentence can name it. */
export interface Placed extends Look {
  thing: ThingId;
  /** On, under or in `of`; neither is there for one that's just in the room. */
  place?: Relation;
  of?: ThingId;
}

/**
 * What the friend's line changes in their drawing (the turn's `draw`): a thing drawn, or one already there changed or
 * taken out. What isn't given stays as it was; `floor` moves it off what it was on.
 */
export interface Change extends Look {
  thing: ThingId;
  place?: Relation | 'floor';
  of?: ThingId;
  gone?: boolean;
}

/** What a chat keeps of a picture being described; the drawing is worked out from the friend's lines, so going back a line takes it back too. */
export interface ToldPicture {
  /** The other games with a picture say which they are (games.ts). */
  game?: undefined;
  things: Placed[];
  /** Set when it's told again (`pictureAgain`): how it went the time before. */
  last?: LastTime;
}

/** How a picture went, for the next try at it: the things the same, the learner's lines that were right, and what the drawing had wrong. */
export interface LastTime {
  same: number;
  of: number;
  right: number;
  lines: number;
  off: ThingId[];
}

/** As many things to say as a picture has, about: enough for a conversation, few enough to finish. */
export const TO_SAY = 6;

// ==== making one ====

const FOOD: readonly ThingId[] = ['egg', 'shrimp', 'mango', 'banana', 'lime'];
const LITTLE: readonly ThingId[] = ['book', 'flowers', 'gift', 'hat', 'bag', 'shoes', 'shirt'];
const ON_TABLE: readonly ThingId[] = ['cat', 'glass', 'plate', 'noodles', 'bowl', 'banana', 'mango', 'book', 'flowers', 'gift', 'hat', 'bag'];
const UNDER: Partial<Record<ThingId, readonly ThingId[]>> = { table: ['cat', 'dog', 'shoes', 'bag', 'gift', 'basket'], bed: ['shoes', 'cat', 'hat', 'gift'] };
const ON_BED: readonly ThingId[] = ['cat', 'dog', 'shirt', 'pillow', 'book', 'gift', 'hat', 'bag'];
const ON_CHAIR: readonly ThingId[] = ['cat', 'book', 'bag', 'gift', 'hat', 'shirt'];
/** What a real picture shows of each: white looks the same as a color nobody has said. */
export const SHOWN_COLORS = COLORS.filter((c) => c !== 'white');

/** What a thing can be where it is: under a bed is too low to sit, and only the open floor has room to run. */
export const statesAt = (thing: ThingId, place?: Relation, of?: ThingId): string[] =>
  (THINGS[thing].states ?? []).filter((s) => (s !== 'running' || !place) && (s !== 'sitting' || of !== 'bed' || place !== 'under'));

/**
 * A picture of a room, from the words the learner knows (`known`, src/tools/pictureWords.ts) where there's a choice of them, and
 * from the others only where there isn't.
 */
export function makePicture(known: ReadonlySet<ThingId>, random: () => number = Math.random): Placed[] {
  const out: Placed[] = [];
  const one = <T>(xs: readonly T[]): T => xs[Math.floor(random() * xs.length)]!;
  /** One of `ids` not in it yet, known if two or more are, so there's still a choice. */
  const choose = (ids: readonly ThingId[]): ThingId | undefined => {
    const left = ids.filter((id) => !out.some((p) => p.thing === id));
    const good = left.filter((id) => known.has(id));
    const from = good.length > 1 || (good.length && random() < .5) ? good : left;
    return from.length ? one(from) : undefined;
  };
  const put = (thing: ThingId | undefined, place?: Relation, of?: ThingId) => {
    if (!thing) return;
    const can = statesAt(thing, place, of);
    out.push({ thing, ...(place && of ? { place, of } : {}), ...(can.length ? { state: one(can) } : {}), ...(THINGS[thing].colored ? { color: one(SHOWN_COLORS) } : {}) });
  };
  const on = (of: ThingId, ids: readonly ThingId[]) => {
    const thing = choose(ids);
    put(thing, 'on', of);
    if (thing === 'plate') put(choose(FOOD), 'on', 'plate');
    if (thing === 'bowl') put(choose(FOOD), 'in', 'bowl');
  };

  const big = choose(['table', 'bed'])!;
  put(big);
  on(big, big === 'table' ? ON_TABLE : ON_BED);
  // The rest, a known word's turn before the others', until there's enough to say.
  const more: { ids: readonly ThingId[]; add: () => void }[] = [
    { ids: ['door'], add: () => put('door') },
    { ids: ['man', 'woman', 'chair', 'fridge', 'fan'], add: () => { const id = choose(random() < .6 ? ['man', 'woman'] : ['chair', 'fridge', 'fan']); put(id); if (id === 'chair') on('chair', ON_CHAIR); } },
    { ids: UNDER[big]!, add: () => put(choose(UNDER[big]!), 'under', big) },
    { ids: ['dog', 'cat', 'basket', 'umbrella'], add: () => { const id = choose(['dog', 'cat', 'dog', 'cat', 'basket', 'umbrella']); put(id); if (id === 'basket') put(choose([...FOOD, 'flowers', 'cat']), 'in', 'basket'); } },
    ...(big === 'table' ? [{ ids: ON_TABLE, add: () => on('table', [...LITTLE, 'glass']) }] : []),
    { ids: ['window', 'tv'], add: () => put(choose(['window', 'tv'])) },
  ];
  const order = more.map((m, i) => ({ m, i, at: (m.ids.some((id) => known.has(id)) ? 0 : 1) + random() * .8 })).sort((a, b) => a.at - b.at || a.i - b.i);
  for (const { m } of order) if (toSay(out).length < TO_SAY) m.add();
  return out;
}

// ==== what there is to say ====

export const holding = (things: readonly Placed[], id: ThingId) => things.some((p) => p.of === id);

/** The things that are something to say by themselves: a table with a cat on it is said by saying where the cat is. */
export const toSay = (things: readonly Placed[]): Placed[] => things.filter((p) => p.place || !holding(things, p.thing));

const an = (word: string) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;

/** A thing that isn't there, as a sentence: "There isn't a hat." */
export const noneOf = (id: ThingId): string => (THINGS[id].many ? `There aren't any ${THINGS[id].english}.` : `There isn't ${an(THINGS[id].english)}.`);

/** A thing in a picture as a sentence: "The cat is sleeping under the table." */
export function factOf(p: Placed): string {
  const { english, many } = THINGS[p.thing];
  const name = p.color ? `${p.color} ${english}` : english;
  const state = p.state ? ` ${p.state}` : '';
  const where = p.place && p.of ? ` ${p.place} the ${THINGS[p.of].english}` : '';
  if (!state && !where) return many ? `There are ${name}.` : `There's ${an(name)}.`;
  return `The ${name} ${many ? 'are' : 'is'}${state}${where}.`;
}

// ==== the friend's drawing ====

/** The drawing with a line's changes made. A thing stays where it is in the list, so what's drawn doesn't move about as more is added. */
export function withChanges(things: readonly Placed[], changes: readonly Change[]): Placed[] {
  let out = [...things];
  for (const { gone, place, of, ...c } of changes) {
    if (gone) {
      // What was on it stays in the drawing, on the floor.
      out = out.filter((p) => p.thing !== c.thing).map((p) => (p.of === c.thing ? without(p) : p));
      continue;
    }
    const was = out.find((p) => p.thing === c.thing);
    const base = was ? (place ? without(was) : was) : { thing: c.thing };
    const next: Placed = { ...base, ...(c.state ? { state: c.state } : {}), ...(c.color ? { color: c.color } : {}), ...(place && place !== 'floor' && of ? { place, of } : {}) };
    out = was ? out.map((p) => (p === was ? next : p)) : [...out, next];
  }
  return out;
}

const without = ({ place: _p, of: _o, ...rest }: Placed): Placed => rest;

/** What the friend has drawn by now. */
export const drawingOf = (chat: Pick<Chat, 'lines'>): Placed[] => chat.lines.reduce<Placed[]>((d, l) => (l.speaker === 'them' && l.turn.draw ? withChanges(d, l.turn.draw) : d), []);

/** The things a line of theirs drew or changed, which the screen drops in. */
export const drawnBy = (chat: Pick<Chat, 'lines'>): ThingId[] => {
  const last = chat.lines[chat.lines.length - 1];
  return last?.speaker === 'them' ? (last.turn.draw ?? []).filter((c) => !c.gone).map((c) => c.thing) : [];
};

// ==== how it went ====

/** Something that isn't the same in the two: `said` is what would have put it right. */
export interface Off {
  thing: ThingId;
  what: 'missing' | 'where' | 'looks' | 'extra';
  said: string;
}

/** A person with nothing said about them is drawn with a blank look; anything else as the first of what it can be. */
const looksLike = (p: Placed) => `${p.state ?? (THINGS[p.thing].states && !isPerson(p.thing) ? THINGS[p.thing].states![0] : '')} ${THINGS[p.thing].colored ? p.color ?? 'white' : ''}`;
const isPerson = (id: ThingId) => id === 'man' || id === 'woman';

/**
 * The learner's picture against the friend's drawing: how many of the things to say are the same, and what isn't, in
 * the picture's order. A thing somewhere on the floor is right wherever it is on it.
 */
export function compare(picture: readonly Placed[], drawing: readonly Placed[]): { same: number; of: number; off: Off[] } {
  const say = toSay(picture);
  const off = say.flatMap((p): Off[] => {
    const d = drawing.find((x) => x.thing === p.thing);
    const what = !d ? 'missing' : d.place !== p.place || d.of !== p.of ? 'where' : looksLike(d) !== looksLike(p) ? 'looks' : null;
    return what ? [{ thing: p.thing, what, said: factOf(p) }] : [];
  });
  const same = say.length - off.length;
  // A table drawn only because the cat was said to be on it isn't a second mistake: where the cat is already says so.
  const blamed = new Set(off.flatMap((o) => drawing.find((d) => d.thing === o.thing)?.of ?? []));
  const extra = drawing.filter((d) => !picture.some((p) => p.thing === d.thing) && !blamed.has(d.thing));
  return { same, of: say.length, off: [...off, ...extra.map((d): Off => ({ thing: d.thing, what: 'extra', said: noneOf(d.thing) }))] };
}

// ==== telling it again ====

/** How a finished conversation about a picture went: the drawing, and the learner's lines. Two scores, since words alone can get a drawing right. */
export function howItWent(chat: Pick<Chat, 'lines'>, picture: ToldPicture, feedback: Pick<SituationFeedback, 'lines'>) {
  return { ...compare(picture.things, drawingOf(chat)), right: linesRight(feedback), lines: feedback.lines.length };
}

/** Whether there's something to put right by telling the picture again. */
export const worthAnother = (how: { off: readonly Off[]; right: number; lines: number }): boolean => how.off.length > 0 || how.right < how.lines;

/** The same picture to tell again from the start, knowing how it went this time. */
export function pictureAgain(chat: Pick<Chat, 'lines'>, picture: ToldPicture, feedback: Pick<SituationFeedback, 'lines'>): ToldPicture {
  const { off, ...how } = howItWent(chat, picture, feedback);
  return { things: picture.things, last: { ...how, off: off.map((o) => o.thing) } };
}

/** What the drawing had wrong the time before and has right now, in the picture's order. */
export function rightThisTime(picture: ToldPicture, off: readonly Off[]): Placed[] {
  const before = new Set(picture.last?.off);
  return toSay(picture.things).filter((p) => before.has(p.thing) && !off.some((o) => o.thing === p.thing));
}

// ==== the conversation it's described in ====

/** Its name on the screen and in Past conversations. */
export const pictureScene = (language: Language): string => `Tell ${friendRoles(language).name} what you see`;

/** Things as the server is sent them. */
export const asSent = (things: readonly Placed[]) => things.map((p) => ({ thing: p.thing, place: p.place ?? ('' as const), of: p.of ?? '', state: p.state ?? '', color: p.color ?? '' }));

/**
 * What's drawn in the room by itself and is on, under or in something in the picture. Only these have an answer to "Where
 * is it?": a dog on the floor is already where it is, and a friend who asked anyway left the learner nothing to say.
 */
const unplaced = (picture: readonly Placed[], drawing: readonly Placed[]): ThingId[] =>
  drawing.filter((d) => !d.place && picture.some((p) => p.thing === d.thing && p.place)).map((d) => d.thing);

/** What a turn is sent of it: how much there is to say, what the friend has drawn, and what of that has a place still to say. A friend who knew the picture would draw it whatever was said. */
export const pictureSent = (picture: ToldPicture, drawing: readonly Placed[]) => ({
  things: toSay(picture.things).length,
  again: !!picture.last,
  drawing: asSent(drawing),
  unplaced: unplaced(picture.things, drawing),
  // What this app draws in a color: a newer server would go on asking an older one for a color it can't keep.
  colored: THING_IDS.filter((id) => THINGS[id].colored),
});

/** What the feedback is sent besides: what it shows, and what the drawing has wrong. */
export const pictureAnswer = (picture: ToldPicture, drawing: readonly Placed[]) => ({
  shows: toSay(picture.things).map(factOf),
  off: compare(picture.things, drawing).off.map((o) => o.said),
});

// ==== reading one back ====

const oneOf = <T extends string>(xs: readonly T[], v: unknown): T | undefined => xs.find((x) => x === v);

/** A thing's look and place as they were saved or sent, keeping only what it can have. */
function readThing(v: unknown): (Change & { place?: Relation | 'floor' }) | null {
  const r = v as Record<string, unknown> | null;
  if (!r || !isThing(r.thing)) return null;
  const { states, colored } = THINGS[r.thing];
  const state = states && oneOf(states, r.state), color = colored && oneOf(COLORS, r.color);
  const place = r.place === 'floor' ? 'floor' as const : oneOf(RELATIONS, r.place);
  const there = place && place !== 'floor' && isThing(r.of) && canBe(r.thing, place, r.of) ? { place, of: r.of } : place === 'floor' ? { place } : {};
  return { thing: r.thing, ...(state ? { state } : {}), ...(color ? { color } : {}), ...there, ...(r.gone === true ? { gone: true } : {}) };
}

/** A turn's `draw`, leaving out what this app has no drawing for (a newer server's). */
export const readChanges = (v: unknown): Change[] => (Array.isArray(v) ? v : []).flatMap((x) => readThing(x) ?? []);

/** A picture's things as they were saved, or undefined when they aren't that. */
export function readThings(v: unknown): Placed[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const read = v.map(readThing);
  return !read.length || read.some((p) => !p || p.gone || p.place === 'floor') ? undefined : (read as Placed[]);
}

/** A saved picture to describe, or undefined when it isn't one. */
export function readTold(v: unknown): ToldPicture | undefined {
  const r = v as { things?: unknown; last?: unknown } | null | undefined;
  const things = readThings(r?.things), last = readLast(r?.last);
  return things && { things, ...(last ? { last } : {}) };
}

function readLast(v: unknown): LastTime | undefined {
  const r = v as Partial<Record<keyof LastTime, unknown>> | null | undefined;
  if (!r || !Array.isArray(r.off)) return undefined;
  const { same, of, right, lines } = r;
  if (![same, of, right, lines].every((n) => Number.isInteger(n) && (n as number) >= 0)) return undefined;
  return { same: same as number, of: of as number, right: right as number, lines: lines as number, off: r.off.filter(isThing) };
}
