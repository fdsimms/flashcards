// A picture to describe in Situations (docs/read-and-listen/architecture.md, Situations, "Describing a picture"): only
// the learner sees it, and the language's friend draws it from what they're told. A picture is a list of things and
// where they are, so what's right about the friend's drawing is worked out here, never by Claude. Pure, so it's
// tested; nothing here grades a card.
import type { Language, SituationFeedback } from '../api';
import { friendRoles } from '../justTalk';
import { linesRight } from '../notMistake';
import type { Chat } from '../situations';
import { canBe, COLORS, isThing, needsPlace, RELATIONS, THINGS, unusual, type Look, type Relation, type ThingId } from './things';

/** A thing in a picture. One of each at most, so a sentence can name it. */
export interface Placed extends Look {
  thing: ThingId;
  /** On, under or in `of`; neither is there for one that's just in the room. */
  place?: Relation;
  of?: ThingId;
  /** In a picture: how far across the room one that stands by itself is (layout.ts, `arranged`). */
  at?: number;
  /** In the friend's drawing: beside it until they're told where it goes. */
  waiting?: true;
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
  /** A thing waits beside the drawing until its place is said. Conversations from before it did went straight in. */
  waits?: true;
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

/** How many things in a picture have a color to say, each a different one. The rest look as they usually do. */
export const TO_COLOR = 3;
/** How often one of those is furniture with something on it, which is then something to say too. */
const COLORED_BIG = .4;

/** What a picture starts from. Each is a different room, and everything else in it is chosen around that. */
const ROOMS: readonly (readonly ThingId[])[] = [['table'], ['table'], ['bed'], ['chair'], ['table', 'chair'], ['bed', 'chair'], ['table', 'fridge'], ['table', 'basket'], ['bed', 'basket'], ['chair', 'basket'], ['bed', 'fan']];
const FOOD: readonly ThingId[] = ['egg', 'shrimp', 'mango', 'banana', 'lime'];
const LOOSE: readonly ThingId[] = ['umbrella', 'bag', 'shoes', 'hat', 'flowers', 'gift', 'book', 'shirt', 'pillow'];
type Kind = 'wall' | 'people' | 'furniture' | 'animal' | 'loose' | 'on' | 'under' | 'in';
/** What can be in the room by itself, and the most of each kind. */
const ALONE: readonly { kind: Kind; ids: readonly ThingId[]; most: number }[] = [
  { kind: 'wall', ids: ['door', 'window', 'tv'], most: 2 },
  { kind: 'people', ids: ['man', 'woman'], most: 2 },
  { kind: 'furniture', ids: ['chair', 'fridge', 'fan'], most: 1 },
  { kind: 'animal', ids: ['dog', 'cat'], most: 2 },
  { kind: 'loose', ids: ['basket', 'basket', 'basket', ...LOOSE], most: 2 },
];
/** What makes sense on, under and in each thing, and how many at once. */
const HELD: readonly { of: ThingId; place: Relation; ids: readonly ThingId[]; most: number }[] = [
  { of: 'table', place: 'on', ids: ['plate', 'bowl', 'noodles', 'glass', 'plate', 'bowl'], most: 2 },
  { of: 'table', place: 'on', ids: ['cat', 'banana', 'mango', 'book', 'flowers', 'gift', 'hat', 'bag', 'basket'], most: 2 },
  { of: 'table', place: 'under', ids: ['cat', 'dog', 'shoes', 'bag', 'gift', 'basket'], most: 2 },
  { of: 'bed', place: 'on', ids: ['cat', 'dog', 'shirt', 'pillow', 'book', 'gift', 'hat', 'bag'], most: 2 },
  { of: 'bed', place: 'under', ids: ['shoes', 'cat', 'hat', 'gift', 'book'], most: 2 },
  { of: 'chair', place: 'on', ids: ['cat', 'book', 'bag', 'gift', 'hat', 'shirt', 'pillow', 'flowers'], most: 1 },
  { of: 'chair', place: 'under', ids: ['shoes', 'hat'], most: 1 },
  { of: 'basket', place: 'in', ids: [...FOOD, ...FOOD, 'flowers', 'cat', 'book', 'hat'], most: 1 },
  { of: 'plate', place: 'on', ids: FOOD, most: 1 },
  { of: 'bowl', place: 'in', ids: FOOD, most: 1 },
];
/** The most on, under or in any one thing: a fourth on a table hides the others. */
const MOST_HELD = 3;
/** How wide everything that stands against the wall or on the floor is together, at the most. */
const ACROSS = 380;
/** How much less often a word the learner doesn't know is chosen than one they do. */
const NOT_KNOWN = .15;

/** What a thing can be where it is: under a bed is too low to sit, and only the open floor has room to run. */
export const statesAt = (thing: ThingId, place?: Relation, of?: ThingId): string[] =>
  (THINGS[thing].states ?? []).filter((s) => (s !== 'running' || !place) && (s !== 'sitting' || of !== 'bed' || place !== 'under'));

/**
 * A picture of a room, mostly from the words the learner knows (`known`, src/tools/pictureWords.ts). Which room, what there's more
 * of in it (people, things on other things, things on the floor) and what has a color are all drawn by lot, so that two with
 * the same words in them aren't the same to describe.
 */
export function makePicture(known: ReadonlySet<ThingId>, random: () => number = Math.random): Placed[] {
  const out: Placed[] = [];
  const one = <T>(xs: readonly T[]): T => xs[Math.floor(random() * xs.length)]!;
  const weigh = (id: ThingId) => (known.has(id) ? 1 : NOT_KNOWN);
  const byWeight = <T>(xs: readonly { x: T; weight: number }[]): T => {
    let at = random() * xs.reduce((sum, { weight }) => sum + weight, 0);
    return (xs.find(({ weight }) => (at -= weight) < 0) ?? xs[xs.length - 1]!).x;
  };
  const put = (thing: ThingId, place?: Relation, of?: ThingId) => {
    const can = statesAt(thing, place, of);
    out.push({ thing, ...(place && of ? { place, of } : {}), ...(can.length ? { state: one(can) } : {}) });
  };
  const has = (id: ThingId) => out.some((p) => p.thing === id);
  const held = (of: ThingId, place: Relation) => out.filter((p) => p.of === of && p.place === place);
  const wide = (id: ThingId) => (id === 'window' || id === 'tv' ? 0 : THINGS[id].size[0] * THINGS[id].scale);
  /** Everywhere something more could go, each kind as likely as this picture has it, however many things are of that kind. */
  const more = () => {
    const room = ACROSS - out.reduce((sum, p) => sum + (p.place ? 0 : wide(p.thing)), 0);
    const free = (kind: Kind, ids: readonly ThingId[], ok: (id: ThingId) => boolean, place?: Relation, of?: ThingId) => {
      const can = ids.filter((id) => !has(id) && ok(id));
      const sum = can.reduce((n, id) => n + weigh(id), 0);
      // A kind with only words they don't know is less likely too.
      return can.map((thing) => ({ x: { thing, place, of }, weight: (leaning[kind] * weigh(thing) * Math.min(1, sum)) / sum }));
    };
    return [
      ...ALONE.flatMap(({ kind, ids, most }) => (out.filter((p) => !p.place && ids.includes(p.thing)).length < most ? free(kind, ids, (id) => wide(id) <= room) : [])),
      ...HELD.flatMap(({ of, place, ids, most }) => (has(of) && held(of, place).length < MOST_HELD && held(of, place).filter((p) => ids.includes(p.thing)).length < most ? free(place, ids, () => true, place, of) : [])),
    ];
  };
  const leaning = Object.fromEntries((['wall', 'people', 'furniture', 'animal', 'loose', 'on', 'under', 'in'] as const).map((k) => [k, .15 + random() * random() * 2])) as Record<Kind, number>;

  const start = byWeight(ROOMS.map((x) => ({ x, weight: x.reduce((n, id) => n * weigh(id), 1) })));
  start.forEach((id) => put(id));
  const colors = COLORS.map((c) => ({ c, at: random() })).sort((a, b) => a.at - b.at).map(({ c }) => c);
  const color = (p: Placed) => {
    const c = colors.find((x) => unusual(p.thing).includes(x));
    if (!c) return;
    colors.splice(colors.indexOf(c), 1);
    p.color = c;
  };
  // Before the rest, since it's one more thing to say.
  if (random() < COLORED_BIG) color(out[0]!);
  while (toSay(out).length < TO_SAY) {
    const can = more();
    if (!can.length) break;
    const { thing, place, of } = byWeight(can);
    put(thing, place, of);
    // A dish has something on it, when there's room for one more thing to say.
    const dish = thing === 'plate' ? 'on' : thing === 'bowl' ? 'in' : undefined;
    if (dish && toSay(out).length < TO_SAY) put(byWeight(FOOD.filter((id) => !has(id)).map((x) => ({ x, weight: weigh(x) }))), dish, thing);
  }
  for (;;) {
    const plain = toSay(out).filter((p) => !p.color && unusual(p.thing).length);
    if (!plain.length || out.filter((p) => p.color).length >= TO_COLOR) return out;
    color(one(plain));
  }
}

/** How much of `things` was in the learner's last pictures (`recent`, the newest first): the same thing says little, and the same thing in the same place or color a lot. */
export function sameness(things: readonly Placed[], recent: readonly (readonly Placed[])[]): number {
  return recent.reduce((sum, was, i) => sum + things.reduce((n, p) => {
    const w = was.find((x) => x.thing === p.thing);
    return n + (!w ? 0 : 1 + (p.place && w.place === p.place && w.of === p.of ? 2 : 0) + (p.color && w.color === p.color ? 2 : 0) + (THINGS[p.thing].holds && THINGS[p.thing].fixed ? 1 : 0));
  }, 0) / (i + 1), 0);
}

// ==== what there is to say ====

export const holding = (things: readonly Placed[], id: ThingId) => things.some((p) => p.of === id);

/** The things that are something to say by themselves: a table with a cat on it is said by saying where the cat is, unless it has a color, and a basket has a place of its own. */
export const toSay = (things: readonly Placed[]): Placed[] => things.filter((p) => p.place || p.color || needsPlace(p.thing) || !holding(things, p.thing));

const an = (word: string) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;

/** A thing that isn't there, as a sentence: "There isn't a hat." */
export const noneOf = (id: ThingId): string => (THINGS[id].many ? `There aren't any ${THINGS[id].english}.` : `There isn't ${an(THINGS[id].english)}.`);

/** A thing in a picture as a sentence: "The cat is sleeping under the table." `floor`: with "on the floor" for what's only there, where its place is part of what there was to say. */
export function factOf(p: Placed, floor = false): string {
  const { english, many } = THINGS[p.thing];
  const name = p.color ? `${p.color} ${english}` : english;
  const state = p.state ? ` ${p.state}` : '';
  const where = p.place && p.of ? ` ${p.place} the ${THINGS[p.of].english}` : floor && needsPlace(p.thing) ? ' on the floor' : '';
  if (!state && !where) return many ? `There are ${name}.` : `There's ${an(name)}.`;
  return `The ${name} ${many ? 'are' : 'is'}${state}${where}.`;
}

// ==== the friend's drawing ====

/** The drawing with a line's changes made. A thing stays where it is in the list, so what's drawn doesn't move about as more is added. `waits`: a new one whose place isn't said waits for it. */
export function withChanges(things: readonly Placed[], changes: readonly Change[], waits = false): Placed[] {
  let out = [...things];
  for (const { gone, place, of, ...c } of changes) {
    if (gone) {
      // What was on it stays in the drawing, on the floor.
      out = out.filter((p) => p.thing !== c.thing).map((p) => (p.of === c.thing ? without(p) : p));
      continue;
    }
    const was = out.find((p) => p.thing === c.thing);
    const base: Placed = was ? (place ? without(was) : was) : { thing: c.thing, ...(waits && !place && needsPlace(c.thing) ? { waiting: true } : {}) };
    const next: Placed = { ...base, ...(c.state ? { state: c.state } : {}), ...(c.color ? { color: c.color } : {}), ...(place && place !== 'floor' && of ? { place, of } : {}) };
    out = was ? out.map((p) => (p === was ? next : p)) : [...out, next];
  }
  return out;
}

const without = ({ place: _p, of: _o, waiting: _w, ...rest }: Placed): Placed => rest;

/** What the friend has drawn by now. */
export const drawingOf = (chat: Pick<Chat, 'lines'>, { waits }: Pick<ToldPicture, 'waits'>): Placed[] => chat.lines.reduce<Placed[]>((d, l) => (l.speaker === 'them' && l.turn.draw ? withChanges(d, l.turn.draw, waits) : d), []);

/** A drawing as the screen shows it: what's in it, and each thing waiting beside it with what's in or on that. */
export function parted(drawing: readonly Placed[]): { inside: Placed[]; waiting: { thing: Placed; held: Placed[] }[] } {
  const rootOf = (p: Placed): Placed => { const of = p.of && drawing.find((x) => x.thing === p.of); return of ? rootOf(of) : p; };
  return {
    inside: drawing.filter((p) => !rootOf(p).waiting),
    waiting: drawing.filter((p) => p.waiting).map((thing) => ({ thing, held: drawing.filter((p) => p !== thing && rootOf(p) === thing) })),
  };
}

/** The things a line of theirs drew or changed, which the screen drops in, with what's in or on one that had been waiting. */
export const drawnBy = (chat: Pick<Chat, 'lines'>, drawing: readonly Placed[] = []): ThingId[] => {
  const last = chat.lines[chat.lines.length - 1];
  const drawn = last?.speaker === 'them' ? (last.turn.draw ?? []).filter((c) => !c.gone) : [];
  const moved = new Set(drawn.flatMap((c) => (c.place && needsPlace(c.thing) ? [c.thing] : [])));
  return [...new Set([...drawn.map((c) => c.thing), ...drawing.flatMap((p) => (p.of && moved.has(p.of) ? [p.thing] : []))])];
};

// ==== how it went ====

/** Something that isn't the same in the two: `said` is what would have put it right. */
export interface Off {
  thing: ThingId;
  what: 'missing' | 'where' | 'looks' | 'extra';
  said: string;
}

/** A person with nothing said about them is drawn with a blank look; anything else as the first of what it can be. */
const stateOf = (p: Placed) => p.state ?? (THINGS[p.thing].states && !isPerson(p.thing) ? THINGS[p.thing].states![0] : undefined);
/** Whether a thing in the drawing has the picture's color. One that looks as it usually does needn't have been said to, and any name for what it is is right. */
const sameColor = (p: Placed, d: Placed) => (p.color ? d.color === p.color : !d.color || !!THINGS[p.thing].usual?.includes(d.color));
const isPerson = (id: ThingId) => id === 'man' || id === 'woman';

/**
 * The learner's picture against the friend's drawing: how many of the things to say are the same, and what isn't, in
 * the picture's order. A thing somewhere on the floor is right wherever it is on it, and one still waiting for its place isn't.
 */
export function compare(picture: readonly Placed[], drawing: readonly Placed[]): { same: number; of: number; off: Off[] } {
  const say = toSay(picture);
  const off = say.flatMap((p): Off[] => {
    const d = drawing.find((x) => x.thing === p.thing);
    const color = !d || sameColor(p, d);
    const what = !d ? 'missing' : d.waiting || d.place !== p.place || d.of !== p.of ? 'where' : !color || stateOf(d) !== stateOf(p) ? 'looks' : null;
    // Given a color it hasn't got, it's said with the one it has.
    return what ? [{ thing: p.thing, what, said: factOf(color ? p : { ...p, color: p.color ?? THINGS[p.thing].usual?.[0] }, true) }] : [];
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
  return { ...compare(picture.things, drawingOf(chat, picture)), right: linesRight(feedback), lines: feedback.lines.length };
}

/** Whether there's something to put right by telling the picture again. */
export const worthAnother = (how: { off: readonly Off[]; right: number; lines: number }): boolean => how.off.length > 0 || how.right < how.lines;

/** The same picture to tell again from the start, knowing how it went this time. */
export function pictureAgain(chat: Pick<Chat, 'lines'>, picture: ToldPicture, feedback: Pick<SituationFeedback, 'lines'>): ToldPicture {
  const { off, ...how } = howItWent(chat, picture, feedback);
  return { things: picture.things, waits: true, last: { ...how, off: off.map((o) => o.thing) } };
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
export const asSent = (things: readonly Placed[]) => things.map((p) => ({ thing: p.thing, place: p.place ?? ('' as const), of: p.of ?? '', state: p.state ?? '', color: p.color ?? '', ...(p.waiting ? { waiting: true } : {}) }));

/**
 * What a turn is sent of it: how much there is to say and how much of that has been told, and what the friend has drawn, with what
 * waits for a place and which of it has a color still to say. Only what has an answer is asked about: a friend who asked where a
 * dog was that was already in its place left the learner nothing to say. Nothing says what the answer is, since a friend who
 * knew the picture would draw it whatever was said.
 */
export function pictureSent(picture: ToldPicture, drawing: readonly Placed[]) {
  const say = toSay(picture.things), drawn = (id: ThingId) => drawing.some((d) => d.thing === id);
  return {
    things: say.length,
    again: !!picture.last,
    drawing: asSent(drawing),
    // One drawn for something else was told too: that it isn't in the picture is the learner's to notice.
    told: say.filter((p) => drawn(p.thing)).length + drawing.filter((d) => !picture.things.some((p) => p.thing === d.thing)).length,
    uncolored: drawing.filter((d) => !d.color && picture.things.some((p) => p.thing === d.thing && p.color)).map((d) => d.thing),
  };
}

/** What the feedback is sent besides: what it shows, and what the drawing has wrong. */
export const pictureAnswer = (picture: ToldPicture, drawing: readonly Placed[]) => ({
  shows: toSay(picture.things).map((p) => factOf(p, true)),
  off: compare(picture.things, drawing).off.map((o) => o.said),
});

// ==== reading one back ====

const oneOf = <T extends string>(xs: readonly T[], v: unknown): T | undefined => xs.find((x) => x === v);

/** A thing's look and place as they were saved or sent, keeping only what it can have. */
function readThing(v: unknown): (Change & { at?: number }) | null {
  const r = v as Record<string, unknown> | null;
  if (!r || !isThing(r.thing)) return null;
  const { states, usual } = THINGS[r.thing];
  const state = states && oneOf(states, r.state), color = usual && oneOf(COLORS, r.color);
  const place = r.place === 'floor' ? 'floor' as const : oneOf(RELATIONS, r.place);
  const at = typeof r.at === 'number' && Number.isFinite(r.at) ? { at: r.at } : {};
  const there = place && place !== 'floor' && isThing(r.of) && canBe(r.thing, place, r.of) ? { place, of: r.of } : place === 'floor' ? { place } : {};
  return { thing: r.thing, ...(state ? { state } : {}), ...(color ? { color } : {}), ...at, ...there, ...(r.gone === true ? { gone: true } : {}) };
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
  return things && { things, ...((v as { waits?: unknown }).waits === true ? { waits: true as const } : {}), ...(last ? { last } : {}) };
}

function readLast(v: unknown): LastTime | undefined {
  const r = v as Partial<Record<keyof LastTime, unknown>> | null | undefined;
  if (!r || !Array.isArray(r.off)) return undefined;
  const { same, of, right, lines } = r;
  if (![same, of, right, lines].every((n) => Number.isInteger(n) && (n as number) >= 0)) return undefined;
  return { same: same as number, of: of as number, right: right as number, lines: lines as number, off: r.off.filter(isThing) };
}
