// A picture to describe in Situations (docs/read-and-listen/architecture.md, Situations, "Describing a picture"): only
// the learner sees it, and the language's friend draws it from what they're told. A picture is a list of things and
// where they are, so what's right about the friend's drawing is worked out here, never by Claude. Pure, so it's
// tested; nothing here grades a card.
import type { Language, SituationFeedback } from '../api';
import { friendRoles } from '../justTalk';
import { linesRight } from '../notMistake';
import type { Chat } from '../situations';
import { isOutside, scaleOf } from './layout';
import { canBe, COLORS, DRAWS, GARMENTS, isGround, isScene, isThing, isWearer, needsPlace, placeInstead, putOn, RELATIONS, SCENES, THING_IDS, THINGS, unusual, WEARERS, wordFor, wornIn, type Color, type Garment, type KnownWord, type Look, type Relation, type Scene, type ThingId, type Wear, type Wearer } from './things';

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
  /** What somebody has on. Without it they look as on their card, and nothing is said of their clothes. */
  wear?: Wear;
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
  /** Something of what they have on: put on, in `color` when that was said, or taken off (`gone`). */
  garment?: Garment;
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
const ROOMS: readonly (readonly ThingId[])[] = [
  ['table'], ['table'], ['bed'], ['chair'], ['table', 'chair'], ['bed', 'chair'], ['table', 'fridge'], ['table', 'basket'], ['bed', 'basket'], ['chair', 'basket'], ['bed', 'fan'],
  ['sofa'], ['sofa'], ['sofa', 'lamp'], ['sofa', 'chair'], ['bed', 'closet'], ['table', 'box'], ['washer', 'basket'], ['bed', 'lamp'],
  ['armchair'], ['armchair', 'lamp'], ['stove'], ['stove', 'table'], ['stove', 'fridge'], ['armchair', 'table'],
];
const FOOD: readonly ThingId[] = ['egg', 'shrimp', 'mango', 'banana', 'lime', 'apple', 'watermelon', 'cake', 'oranges', 'tomato', 'corn', 'grapes', 'bread', 'icecream', 'durian'];
const LOOSE: readonly ThingId[] = ['umbrella', 'bag', 'shoes', 'hat', 'flowers', 'gift', 'book', 'shirt', 'pillow', 'lamp', 'backpack', 'ball', 'doll', 'newspaper', 'computer', 'trashcan', 'broom', 'pot', 'bottle', 'alarmclock', 'suitcase', 'telephone', 'violin', 'wallet'];
type Kind = 'wall' | 'people' | 'furniture' | 'animal' | 'loose' | 'on' | 'under' | 'in';
type Group = { kind: Kind; ids: readonly ThingId[]; most: number };
const EVERYBODY: Group = { kind: 'people', ids: ['man', 'woman', 'man', 'woman', 'girl', 'boy', 'baby', 'grandmother', 'grandfather'], most: 2 };
/** What can be in the room by itself, and the most of each kind. */
const ALONE: readonly Group[] = [
  { kind: 'wall', ids: ['door', 'window', 'tv', 'clock', 'mirror', 'painting', 'shelf', 'towel'], most: 2 },
  EVERYBODY,
  { kind: 'furniture', ids: ['chair', 'fridge', 'fan', 'closet', 'washer', 'armchair', 'stove', 'ladder'], most: 1 },
  { kind: 'animal', ids: ['dog', 'cat', 'dog', 'cat', 'rabbit', 'chicken', 'pig', 'monkey', 'elephant', 'turtle', 'mouse', 'tiger', 'snake', 'bear'], most: 2 },
  { kind: 'loose', ids: ['basket', 'basket', 'basket', 'box', 'box', ...LOOSE], most: 2 },
];
/** How often a picture is outside rather than in a room, and when something that's only there was missed. And how many words of what's in a place it takes to go there. */
const OUTSIDE = .4, OWED_OUTSIDE = .8, LEAST_THERE = 4;
/** What each place outside starts from and what can be there, the clouds apart. */
const PLACES: Record<Scene, { starts: readonly (readonly ThingId[])[]; alone: readonly Group[] }> = {
  street: {
    starts: [['house'], ['store'], ['school'], ['hotel'], ['bus'], ['car'], ['taxi'], ['tuktuk'], ['motorbike'], ['bicycle'], ['house', 'tree'], ['store', 'taxi'], ['hotel', 'tuktuk'], ['tree', 'car']],
    alone: [
      { kind: 'furniture', ids: ['house', 'store', 'school', 'hotel'], most: 2 }, { kind: 'on', ids: ['tree', 'bench'], most: 1 },
      { kind: 'wall', ids: ['car', 'bus', 'taxi', 'motorbike', 'bicycle', 'tuktuk'], most: 2 },
      // No baby: it would be sitting in the road.
      { ...EVERYBODY, ids: EVERYBODY.ids.filter((id) => id !== 'baby') },
      { kind: 'animal', ids: ['dog', 'cat', 'dog', 'cat', 'chicken', 'monkey', 'elephant', 'mouse'], most: 2 },
      { kind: 'loose', ids: ['umbrella', 'suitcase', 'bag', 'ball', 'newspaper', 'trashcan', 'backpack', 'box', 'flowers', 'broom', 'wallet', 'bottle', 'hat', 'basket'], most: 2 },
    ],
  },
  park: {
    starts: [['tree'], ['tree'], ['bench'], ['duck'], ['bicycle'], ['tree', 'bench'], ['tree', 'bicycle'], ['bench', 'bicycle']],
    alone: [
      { kind: 'on', ids: ['tree', 'bench'], most: 2 }, { kind: 'wall', ids: ['bicycle'], most: 1 }, EVERYBODY,
      { kind: 'animal', ids: ['dog', 'cat', 'duck', 'rabbit', 'turtle', 'snake', 'monkey', 'bear', 'goat', 'tiger'], most: 2 },
      { kind: 'loose', ids: ['ball', 'book', 'umbrella', 'violin', 'flowers', 'basket', 'backpack', 'doll', 'trashcan', 'watermelon', 'gift', 'bottle', 'newspaper'], most: 2 },
    ],
  },
  beach: {
    starts: [['umbrella'], ['dolphin'], ['umbrella', 'ball'], ['ball'], ['basket'], ['dolphin', 'umbrella']],
    alone: [
      { kind: 'furniture', ids: ['dolphin'], most: 1 }, EVERYBODY,
      { kind: 'animal', ids: ['dog', 'turtle', 'cat', 'dog', 'turtle', 'elephant', 'duck'], most: 2 },
      { kind: 'loose', ids: ['umbrella', 'ball', 'icecream', 'bottle', 'book', 'hat', 'bag', 'shoes', 'watermelon', 'pineapple', 'basket', 'durian', 'beer', 'chair', 'backpack'], most: 3 },
    ],
  },
  farm: {
    starts: [['house'], ['cow'], ['horse'], ['goat'], ['duck'], ['tree', 'goat'], ['house', 'tree'], ['horse', 'house']],
    alone: [
      { kind: 'furniture', ids: ['house'], most: 1 }, { kind: 'on', ids: ['tree'], most: 1 }, { kind: 'wall', ids: ['cow', 'horse'], most: 2 }, EVERYBODY,
      { kind: 'animal', ids: ['goat', 'duck', 'pig', 'chicken', 'rabbit', 'dog', 'cat', 'mouse', 'elephant', 'snake'], most: 2 },
      { kind: 'loose', ids: ['basket', 'corn', 'broom', 'hat', 'box', 'ladder', 'flowers', 'egg', 'watermelon', 'bottle', 'pineapple'], most: 2 },
    ],
  },
};
/** What's in the sky. */
const WEATHER: readonly { x: ThingId; weight: number }[] = [{ x: 'sun', weight: 3 }, { x: 'cloud', weight: 2 }, { x: 'rain', weight: 2 }, { x: 'moon', weight: 2 }];
const isWeather = (id: ThingId) => WEATHER.some(({ x }) => x === id);
/** How often there's any where all of it would be a new word: always, and a car or a tree never got to be one. */
const NEW_WEATHER = .3;
/** A cloud can be there with the sun or the moon. */
const CLOUDS: Group = { kind: 'wall', ids: ['cloud'], most: 1 };
/** How often the sky is the color that goes with the weather: blue, or gray in the rain. */
const AS_EVER = .5;
const THERE = Object.fromEntries(SCENES.map((s) => [s, [...new Set(PLACES[s].alone.flatMap(({ ids }) => [...ids]))]])) as Record<Scene, ThingId[]>;
const thereIn = (scene: Scene): ThingId[] => THERE[scene];
/** The places outside that something which is only ever there can be in. */
export const scenesOf = (id: ThingId): Scene[] => (THINGS[id].outdoors ? SCENES.filter((s) => id === 'sky' || isWeather(id) || thereIn(s).includes(id)) : []);
/** What a picture can have without anything else to be on or in. */
export const byItself = (id: ThingId): boolean => isGround(id) || isWeather(id) || ROOMS.some((r) => r.includes(id)) || ALONE.some(({ ids }) => ids.includes(id)) || SCENES.some((s) => thereIn(s).includes(id));
/** What makes sense on, under and in each thing, and how many at once. */
const HELD: readonly { of: ThingId; place: Relation; ids: readonly ThingId[]; most: number }[] = [
  { of: 'table', place: 'on', ids: ['plate', 'bowl', 'noodles', 'glass', 'plate', 'bowl', 'coffee', 'milk', 'cake', 'pineapple', 'watermelon', 'apple'], most: 2 },
  { of: 'table', place: 'on', ids: ['cat', 'banana', 'mango', 'book', 'flowers', 'gift', 'hat', 'bag', 'basket', 'lamp', 'computer', 'newspaper'], most: 2 },
  { of: 'table', place: 'under', ids: ['cat', 'dog', 'shoes', 'bag', 'gift', 'basket', 'box', 'ball', 'backpack', 'rabbit', 'chicken', 'turtle', 'mouse'], most: 2 },
  { of: 'bed', place: 'on', ids: ['cat', 'dog', 'shirt', 'pillow', 'book', 'gift', 'hat', 'bag', 'baby', 'doll', 'backpack', 'computer', 'newspaper'], most: 2 },
  { of: 'bed', place: 'under', ids: ['shoes', 'cat', 'hat', 'gift', 'book', 'ball', 'mouse', 'turtle'], most: 2 },
  { of: 'sofa', place: 'on', ids: ['cat', 'dog', 'pillow', 'book', 'gift', 'bag', 'hat', 'shirt', 'baby', 'doll', 'backpack', 'newspaper', 'rabbit'], most: 2 },
  { of: 'chair', place: 'on', ids: ['cat', 'book', 'bag', 'gift', 'hat', 'shirt', 'pillow', 'flowers', 'doll', 'backpack', 'newspaper', 'rabbit', 'chicken', 'monkey'], most: 1 },
  { of: 'chair', place: 'under', ids: ['shoes', 'hat', 'ball', 'mouse'], most: 1 },
  { of: 'basket', place: 'in', ids: [...FOOD, ...FOOD, 'flowers', 'cat', 'book', 'hat', 'ball', 'rabbit', 'pineapple', 'pineapple'], most: 1 },
  { of: 'box', place: 'in', ids: ['cat', 'rabbit', 'chicken', 'turtle', 'mouse', 'ball', 'doll', 'book', 'shoes', 'apple', 'pineapple', 'hat'], most: 1 },
  { of: 'plate', place: 'on', ids: FOOD, most: 1 },
  { of: 'table', place: 'on', ids: ['bread', 'beer', 'bottle', 'pot', 'alarmclock', 'telephone', 'wallet', 'oranges', 'durian', 'grapes', 'tomato', 'corn', 'lime', 'shrimp', 'icecream'], most: 2 },
  { of: 'bed', place: 'on', ids: ['towel', 'telephone', 'wallet', 'violin', 'suitcase', 'alarmclock'], most: 1 },
  { of: 'armchair', place: 'on', ids: ['cat', 'dog', 'pillow', 'book', 'gift', 'bag', 'hat', 'baby', 'doll', 'newspaper', 'rabbit', 'towel', 'violin', 'telephone'], most: 1 },
  { of: 'stove', place: 'on', ids: ['pot', 'pot', 'bowl', 'plate', 'bottle'], most: 1 },
  { of: 'bench', place: 'on', ids: ['cat', 'book', 'bag', 'hat', 'newspaper', 'baby', 'backpack', 'doll', 'flowers', 'gift', 'bottle', 'violin', 'icecream', 'telephone', 'wallet', 'bread', 'towel'], most: 2 },
  { of: 'tree', place: 'under', ids: ['cat', 'dog', 'rabbit', 'ball', 'shoes', 'backpack', 'basket', 'book', 'goat', 'chicken', 'duck', 'violin', 'snake', 'monkey', 'turtle', 'pig', 'suitcase', 'apple', 'oranges', 'mango', 'durian'], most: 2 },
  { of: 'bowl', place: 'in', ids: FOOD, most: 1 },
];
/** The most on, under or in any one thing: a fourth on a table hides the others. */
const MOST_HELD = 3;
/** How much of the floor one stands in front of. Houses are behind everything else, so they take up half. */
const FAR = .5;
const wideAt = (outside: boolean) => Object.fromEntries(THING_IDS.map((id) => { const { stands, size } = THINGS[id]; return [id, stands.on === 'wall' && id !== 'door' ? 0 : size[0] * scaleOf(id, outside) * (['house', 'store', 'school', 'hotel', 'dolphin'].includes(id) ? FAR : 1)]; })) as Record<ThingId, number>;
const WIDE = wideAt(false), WIDE_OUTSIDE = wideAt(true);
/** How wide everything that stands against the wall or on the floor is together, at the most. */
const ACROSS = 380;

/**
 * The words in a picture that the learner doesn't know, at the most: one or two, drawn by lot, and always that many while the deck
 * lacks any, so there's something to ask about. The rest are words they know (the owner's choice, 2 January 2027, over leaving out
 * words the deck hasn't got, and over every word being as likely as another).
 */
export const MOST_NEW = 2;
/** How often one of two new words is a color, and how often the color of a wall or a floor whose word is new is told. */
const NEW_COLOR = .4, NEW_GROUND = .15;
/** How much less often a picture starts with furniture whose word is new, and how often the next thing in it is one that was missed. */
const NEW_ROOM = .3, MISSED = .5;
/** Colors to draw from at the least, since a shirt, pants and shoes each have their own. */
const LEAST_COLORS = 4;
/** What somebody can have besides, how often each, and the most of it: everybody in everything would be the same again. */
const EXTRAS = ['hat', 'glasses', 'jacket', 'tie', 'scarf', 'socks', 'bag'] as const satisfies readonly Garment[];
const EXTRA = .2, MOST_EXTRA = 2;
/** Whether one goes with the rest: a tie is on a shirt, a scarf would be over it, and socks don't show under everything. */
const goesWith = (g: (typeof EXTRAS)[number], on: readonly Garment[]): boolean => (g === 'tie' ? on.includes('shirt') && !on.includes('scarf') : g === 'scarf' ? !on.includes('tie') : g === 'socks' ? on.includes('shorts') || on.includes('skirt') : true);
type Outfits = readonly (readonly Garment[])[];
const HIS: Outfits = [['shirt', 'pants', 'shoes'], ['shirt', 'shorts', 'shoes']];
const HERS: Outfits = [['shirt', 'pants', 'shoes'], ['shirt', 'shorts', 'shoes'], ['shirt', 'skirt', 'shoes'], ['dress', 'shoes'], ['dress', 'shoes']];
const OUTFITS: Record<Wearer, Outfits> = { man: HIS, woman: HERS, grandfather: HIS, grandmother: HERS };
/** Who can have it on in a picture. */
export const whoWears = (garment: Garment): Wearer[] => WEARERS.filter((who) => EXTRAS.some((g) => g === garment) || OUTFITS[who].some((o) => o.includes(garment)));
const wearer = (id: ThingId): Wearer | undefined => (isWearer(id) ? id : undefined);
/** Clothes that lie about are in no picture with somebody who has some on: "the red shirt" would be either. */
const CLOTHES: readonly ThingId[] = ['shirt', 'hat', 'shoes', 'bag'];

/** What a thing can be where it is: under a bed is too low to sit, and only the open floor has room to run. */
export const statesAt = (thing: ThingId, place?: Relation, of?: ThingId): string[] =>
  (THINGS[thing].states ?? []).filter((s) => (s !== 'running' || !place) && (s !== 'sitting' || of !== 'bed' || place !== 'under'));

/**
 * A picture of a room, or of somewhere outside, from the words the learner knows (`known`, src/tools/pictureWords.ts) and one or two they don't
 * (`MOST_NEW`). Which place, what there's more of in it (people, things on other things, things on the floor) and what has a color
 * are all drawn by lot, so that two with the same words in them aren't the same to describe. `wanted` is what was missed, known
 * or not.
 */
export function makePicture(known: ReadonlySet<KnownWord>, random: () => number = Math.random, wanted: ReadonlySet<KnownWord> = new Set()): Placed[] {
  const out: Placed[] = [], inIt = new Set<ThingId>();
  const one = <T>(xs: readonly T[]): T => xs[Math.floor(random() * xs.length)]!;
  const mixed = <T>(xs: readonly T[]): T[] => xs.map((x) => ({ x, at: random() })).sort((a, b) => a.at - b.at).map(({ x }) => x);
  type Weighed<T> = { x: T; weight: number };
  const byWeight = <T>(xs: readonly Weighed<T>[]): T => {
    let at = random() * xs.reduce((sum, { weight }) => sum + weight, 0);
    return (xs.find(({ weight }) => (at -= weight) < 0) ?? xs[xs.length - 1]!).x;
  };

  // ---- how many new words, and which so far ----
  const isNew = (id: KnownWord) => !known.has(id);
  const fresh = new Set<KnownWord>();
  let most = THING_IDS.some((id) => known.has(id)) ? 1 + Math.floor(random() * MOST_NEW) : Infinity;
  const left = () => most - fresh.size;
  /** The new words among `ids` that the picture hasn't got yet. */
  const costs = (ids: readonly KnownWord[]) => ids.reduce((n, id) => (isNew(id) && !fresh.has(id) ? n + 1 : n), 0);
  /** Whether there's room for them among the new ones. What was missed comes back though that's a word more. */
  const affords = (ids: readonly KnownWord[]) => costs(ids) <= left() || ids.some((id) => wanted.has(id));
  const use = (...ids: KnownWord[]) => ids.filter(isNew).forEach((id) => fresh.add(id));
  /** One of them: a known word, or a new one as often as it takes to have them all in by the end, and often one that was missed. Anything at all once there's none of the kind. */
  const mix = <T>(xs: readonly Weighed<T>[], words: (x: T) => readonly KnownWord[], slots: number): T => {
    const all = xs.map((w) => ({ ...w, cost: costs(words(w.x)) })), fits = all.filter((w) => w.cost <= left()), from = fits.length ? fits : all;
    const missed = wanted.size ? from.filter((w) => words(w.x).some((id) => wanted.has(id) && !inIt.has(id as ThingId))) : [];
    if (missed.length && random() < MISSED) return byWeight(missed);
    const news = from.filter((w) => w.cost > 0), olds = from.filter((w) => !w.cost);
    return byWeight(!news.length || (olds.length && random() >= left() / slots) ? olds : news);
  };

  // ---- colors ----
  const missedFirst = (a: Color, b: Color) => Number(wanted.has(b)) - Number(wanted.has(a));
  const unknown = mixed(COLORS.filter(isNew)).sort(missedFirst), own = mixed(COLORS.filter((c) => !isNew(c))).sort(missedFirst);
  const newColor = own.length && unknown.length && (wanted.has(unknown[0]!) || (most > 1 && random() < NEW_COLOR));
  if (newColor) most -= 1;
  const palette = !own.length ? unknown : [...(newColor ? unknown.slice(0, 1) : []), ...own];
  for (const c of unknown) if (palette.length < LEAST_COLORS && !palette.includes(c)) palette.push(c);
  const used = new Map<Color, number>();
  /** The next color that `can` be had, one that isn't in the picture yet while there is one. */
  const nextColor = (can: readonly Color[], not: readonly Color[] = []): Color => {
    const free = (from: readonly Color[]) => from.filter((c) => can.includes(c) && !not.includes(c)).sort((a, b) => (used.get(a) ?? 0) - (used.get(b) ?? 0))[0];
    const c = free(palette) ?? free(COLORS)!;
    used.set(c, (used.get(c) ?? 0) + 1);
    return c;
  };
  const color = (p: Placed) => { p.color = nextColor(unusual(p.thing)); };

  // ---- things ----
  const put = (thing: ThingId, place?: Relation, of?: ThingId) => {
    const can = statesAt(thing, place, of);
    const p: Placed = { thing, ...(place && of ? { place, of } : {}), ...(can.length ? { state: one(can) } : {}) };
    out.push(p);
    inIt.add(thing);
    use(thing);
    return p;
  };
  const has = (id: ThingId) => inIt.has(id);
  const held = (of: ThingId, place: Relation) => out.filter((p) => p.of === of && p.place === place);
  const slots = () => TO_SAY - told(out).length - out.filter((p) => p.wear).length;
  const goes = (id: ThingId) => !CLOTHES.includes(id) || !out.some((p) => p.wear);
  /** Everywhere something more could go, each kind as likely as this picture has it, however many things are of that kind. */
  const more = () => {
    const wide = scene ? WIDE_OUTSIDE : WIDE;
    const room = ACROSS - out.reduce((sum, p) => sum + (p.place || isGround(p.thing) ? 0 : wide[p.thing]), 0);
    const free = (kind: Kind, ids: readonly ThingId[], ok: (id: ThingId) => boolean, place?: Relation, of?: ThingId) => {
      const can = ids.filter((id) => !has(id) && goes(id) && ok(id));
      return can.map((thing) => ({ x: { thing, place, of }, weight: leaning[kind] / can.length }));
    };
    return [
      ...(scene ? [...PLACES[scene].alone, ...(has('rain') ? [] : [CLOUDS])] : ALONE).flatMap(({ kind, ids, most }) => (out.filter((p) => !p.place && ids.includes(p.thing)).length < most ? free(kind, ids, (id) => wide[id] <= room) : [])),
      ...HELD.flatMap(({ of, place, ids, most }) => (has(of) && held(of, place).length < MOST_HELD && held(of, place).filter((p) => ids.includes(p.thing)).length < most ? free(place, ids, () => true, place, of) : [])),
    ];
  };
  const leaning = Object.fromEntries((['wall', 'people', 'furniture', 'animal', 'loose', 'on', 'under', 'in'] as const).map((k) => [k, .15 + random() * random() * 2])) as Record<Kind, number>;
  /** Everything they have on, each its own color, where that isn't too many new words. */
  const dress = (p: Placed, who: Wearer) => {
    const isOwed = (o: readonly Garment[]) => o.some((g) => wanted.has(g)) || EXTRAS.some((g) => wanted.has(g) && goesWith(g, o));
    // One missed comes back though that's a word more.
    const all = OUTFITS[who].filter((o) => costs(o) <= left() || isOwed(o)), owed = all.filter(isOwed);
    if (!all.length) return;
    const wear = [...mix((owed.length ? owed : all).map((x) => ({ x, weight: 1 })), (x) => x, Math.max(1, slots()))];
    use(...wear);
    for (const g of mixed(EXTRAS).sort((a, b) => Number(wanted.has(b)) - Number(wanted.has(a)))) {
      if (wear.filter((w) => EXTRAS.some((e) => e === w)).length < MOST_EXTRA && goesWith(g, wear) && affords([g]) && random() < (wanted.has(g) ? .8 : EXTRA)) { wear.push(g); use(g); }
    }
    const on: Color[] = [];
    p.wear = Object.fromEntries(GARMENTS.filter((g) => wear.includes(g)).map((g) => { const c = nextColor(COLORS, on); on.push(c); return [g, c]; }));
  };

  // ---- where it is ----
  /** Whether the color of a wall, a floor or the sky is told. One whose word is new is mostly left as it always is, with nothing to say of it. */
  const tells = (thing: ThingId) => !isNew(thing) || wanted.has(thing) || (left() > 0 && (most === Infinity || random() < NEW_GROUND));
  const ground = (thing: ThingId, give: (() => Color) | null) => {
    if (give || isScene(thing)) use(thing);
    out.push({ thing, ...(give ? { color: give() } : {}) });
    inIt.add(thing);
  };
  const isOwed = (s: Scene) => wanted.has(s) || [...wanted].some((id) => isThing(id) && scenesOf(id).includes(s));
  const enough = (s: Scene) => most === Infinity || thereIn(s).filter((id) => !isNew(id) && !CLOTHES.includes(id)).length >= LEAST_THERE;
  const places = SCENES.filter((s) => affords([s]) && (isOwed(s) || enough(s))), due = places.filter(isOwed);
  const scene = places.length && random() < (due.length ? OWED_OUTSIDE : OUTSIDE) ? mix((due.length ? due : places).map((x) => ({ x, weight: 1 })), (x) => [x], TO_SAY) : null;
  if (scene) {
    use(scene);
    const skies = WEATHER.filter(({ x }) => affords([x]));
    const weather = skies.some(({ x }) => !isNew(x) || wanted.has(x)) || (skies.length && (most === Infinity || random() < NEW_WEATHER)) ? mix(skies, (x) => [x], TO_SAY) : null;
    if (weather) use(weather);
    const ever: Color = weather === 'moon' ? 'black' : weather === 'rain' ? 'gray' : 'blue';
    ground('sky', !tells('sky') ? null : () => {
      if (!isNew(ever) && (weather === 'moon' || random() < AS_EVER)) { use(ever); used.set(ever, 1); return ever; }
      // Black is night.
      return nextColor(COLORS.filter((c) => c !== 'black'));
    });
    ground(scene, null);
    if (weather) put(weather);
  } else {
    for (const thing of ['wall', 'floor'] as const) ground(thing, tells(thing) ? () => nextColor(unusual(thing), out.flatMap((x) => x.color ?? [])) : null);
  }
  const rooms = (scene ? PLACES[scene].starts : ROOMS).map((x) => ({ x, weight: x.reduce((n, id) => (isNew(id) && most !== Infinity ? n * NEW_ROOM : n), 1) }));
  const roomy = rooms.filter(({ x }) => costs(x) <= left()), owed = roomy.filter(({ x }) => x.some((id) => wanted.has(id)));
  // Outside there's enough to go on without one, where its words would be too many new ones, or would leave none for the rest.
  const startless = scene && (!roomy.length || (!owed.length && roomy.every(({ x }) => costs(x) > 0) && random() < .5));
  const start = startless ? [] : byWeight(owed.length && random() < MISSED ? owed : roomy.length ? roomy : rooms).map((id) => put(id));
  // Before the rest, since it's one more thing to say.
  if (start[0] && unusual(start[0].thing).length && random() < COLORED_BIG) color(start[0]);
  while (slots() > 0) {
    const can = more();
    // Outside there can be too little for as much as there is to say, or too little of it known: then it's another picture.
    if (!can.length || (scene && !wanted.size && !can.some(({ x }) => costs([x.thing]) <= left()))) return makePicture(known, random, wanted);
    const { thing, place, of } = mix(can, (x) => [x.thing], slots());
    const p = put(thing, place, of), who = wearer(thing);
    if (who && !CLOTHES.some(has)) dress(p, who);
    // A dish has something on it, when there's room for one more thing to say.
    const dish = thing === 'plate' ? 'on' : thing === 'bowl' ? 'in' : undefined;
    if (dish && slots() > 0) put(mix(FOOD.filter((id) => !has(id)).map((x) => ({ x, weight: 1 })), (x) => [x], slots()), dish, thing);
  }
  // Somebody's clothes are colors to say too.
  const toColor = TO_COLOR - (out.some((p) => p.wear) ? 1 : 0);
  for (;;) {
    const plain = told(out).filter((p) => !p.color && unusual(p.thing).length);
    if (!plain.length || told(out).filter((p) => p.color).length >= toColor) return out;
    color(one(plain));
  }
}

/** What there is to say but the color of the room itself. */
const told = (things: readonly Placed[]) => toSay(things).filter((p) => !isGround(p.thing));

/** The words in a picture, each once: its things, what's worn in it and the colors to say. */
export const wordsIn = (things: readonly Placed[]): KnownWord[] => [...new Set(toSay(things).flatMap((p): KnownWord[] => [p.thing, ...(p.of ? [p.of] : []), ...wornIn(p.wear), ...(p.color ? [p.color] : []), ...Object.values(p.wear ?? {}).flatMap((c) => c || [])]))];

/** How much of `things` was in the learner's last pictures (`recent`, the newest first): the same thing says little, and the same thing in the same place or color a lot. */
export function sameness(things: readonly Placed[], recent: readonly (readonly Placed[])[]): number {
  return recent.reduce((sum, was, i) => sum + things.reduce((n, p) => {
    const w = was.find((x) => x.thing === p.thing);
    return n + (!w ? 0 : 1 + (isScene(p.thing) ? 2 : 0) + (p.place && w.place === p.place && w.of === p.of ? 2 : 0) + (p.color && w.color === p.color ? 2 : 0) + (THINGS[p.thing].holds && THINGS[p.thing].fixed ? 1 : 0));
  }, 0) / (i + 1), 0);
}

// ==== what there is to say ====

export const holding = (things: readonly Placed[], id: ThingId) => things.some((p) => p.of === id);

/** The things that are something to say by themselves: a table with a cat on it is said by saying where the cat is, unless it has a color, and a basket has a place of its own. The room itself, and the sky, is only its color, and a place outside is where it is. */
export const toSay = (things: readonly Placed[]): Placed[] => things.filter((p) => (isScene(p.thing) ? true : isGround(p.thing) ? p.color : p.place || p.color || needsPlace(p.thing) || !holding(things, p.thing)));

const an = (word: string) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;

/** How where a picture is and its weather are said. */
const IT_IS: Partial<Record<ThingId, string>> = { street: 'on a street', park: 'in a park', beach: 'at the beach', farm: 'on a farm', sun: 'sunny', cloud: 'cloudy', rain: 'raining' };
/** What something is lying on when it isn't on, under or in anything. */
export type Under = 'floor' | 'ground';
export const underIn = (things: readonly Placed[]): Under => (isOutside(things) ? 'ground' : 'floor');

/** A thing that isn't there, as a sentence: "There isn't a hat." */
export const noneOf = (id: ThingId): string => (IT_IS[id] ? `It isn't ${IT_IS[id]}.` : THINGS[id].many || THINGS[id].some ? `There ${THINGS[id].many ? "aren't" : "isn't"} any ${THINGS[id].english}.` : `There isn't ${an(THINGS[id].english)}.`);

/** A thing in a picture as a sentence: "The cat is sleeping under the table." `under`: with "on the floor" for what's only there, where its place is part of what there was to say. */
export function factOf(p: Placed, under?: Under): string {
  const { english, many, some } = THINGS[p.thing], is = IT_IS[p.thing];
  if (is && !p.color) return `It's ${is}.`;
  if (isGround(p.thing)) return `The ${english} is ${p.color ?? THINGS[p.thing].usual![0]}.`;
  const name = p.color ? `${p.color} ${english}` : english;
  const state = p.state ? ` ${p.state}` : '';
  const where = p.place && p.of ? ` ${p.place} the ${THINGS[p.of].english}` : under && needsPlace(p.thing) ? ` on the ${under}` : '';
  if (!state && !where) return many ? `There are ${name}.` : `There's ${some ? name : an(name)}.`;
  return `The ${name} ${many ? 'are' : 'is'}${state}${where}.`;
}

const listed = (names: readonly string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]!);
/** What somebody has on, or only `some` of it, as a sentence: "The woman is wearing a red shirt and black shoes." A bag is carried. Null with nothing to say. */
export function wornFact(p: Placed, some: readonly Garment[] = wornIn(p.wear), not = false): string | null {
  const names = (of: readonly Garment[]) => of.filter((g) => some.includes(g)).map((g) => { const { english, many } = wordFor(g), name = p.wear?.[g] ? `${p.wear[g]} ${english}` : english; return many ? name : an(name); });
  const worn = names(GARMENTS.filter((g) => g !== 'bag')), bag = names(['bag']);
  const doing = [...(worn.length ? [`wearing ${listed(worn)}`] : []), ...(bag.length ? [`carrying ${bag[0]}`] : [])];
  return doing.length ? `The ${THINGS[p.thing].english} ${not ? "isn't" : 'is'} ${doing.join(not ? ' or ' : ' and ')}.` : null;
}
/** Everything there is to say of a thing in a picture, a sentence each. */
export const factsOf = (p: Placed, under?: Under): string[] => [factOf(p, under), ...[wornFact(p)].flatMap((f) => f ?? [])];

// ==== the friend's drawing ====

/** The drawing with a line's changes made. A thing stays where it is in the list, so what's drawn doesn't move about as more is added. `waits`: a new one whose place isn't said waits for it. */
export function withChanges(things: readonly Placed[], changes: readonly Change[], waits = false): Placed[] {
  let out = [...things];
  for (const { gone, place, of, garment, ...c } of changes) {
    if (garment) {
      const who = out.find((p) => p.thing === c.thing), { [garment]: _, ...rest } = who?.wear ?? {};
      const next: Placed = { ...(who ?? { thing: c.thing }), ...(c.state ? { state: c.state } : {}), wear: gone ? rest : putOn(who?.wear ?? {}, garment, c.color) };
      out = who ? out.map((p) => (p === who ? next : p)) : [...out, next];
      continue;
    }
    if (gone) {
      // What was on it stays in the drawing, on the floor.
      out = out.filter((p) => p.thing !== c.thing).map((p) => (p.of === c.thing ? without(p) : p));
      continue;
    }
    // It's in one place: told that it's a beach, the friend paints over a wall.
    out = out.filter((p) => !placeInstead(c.thing).includes(p.thing));
    const was = out.find((p) => p.thing === c.thing);
    const base: Placed = was ? (place ? without(was) : was) : { thing: c.thing, ...(waits && !place && needsPlace(c.thing) ? { waiting: true } : {}) };
    const next: Placed = { ...base, ...(c.state ? { state: c.state } : {}), ...(c.color ? { color: c.color } : {}), ...(place && place !== 'floor' && of ? { place, of } : {}) };
    out = was ? out.map((p) => (p === was ? next : p)) : [...out, next];
  }
  return out;
}

const without = ({ place: _p, of: _o, waiting: _w, ...rest }: Placed): Placed => rest;

/** What the friend has drawn by now. Somebody's clothes are only penciled in until they're said, where the picture has any. */
export const drawingOf = (chat: Pick<Chat, 'lines'>, { waits, things = [] }: Partial<Pick<ToldPicture, 'waits' | 'things'>>): Placed[] =>
  chat.lines.reduce<Placed[]>((d, l) => (l.speaker === 'them' && l.turn.draw ? withChanges(d, l.turn.draw, waits) : d), [])
    .map((p) => (wearer(p.thing) && !p.wear && things.some((x) => (x.thing === p.thing ? x.wear : isGround(x.thing) && !things.some((y) => y.thing === p.thing))) ? { ...p, wear: {} } : p));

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
  what: 'missing' | 'where' | 'looks' | 'wears' | 'extra';
  said: string;
}

/** A person with nothing said about them is drawn with a blank look; anything else as the first of what it can be. */
const stateOf = (p: Placed) => p.state ?? (THINGS[p.thing].states && !isPerson(p.thing) ? THINGS[p.thing].states![0] : undefined);
/** Whether a thing in the drawing has the picture's color. One that looks as it usually does needn't have been said to, and any name for what it is is right. */
const sameColor = (p: Placed, d: Placed) => (p.color ? d.color === p.color : !d.color || !!THINGS[p.thing].usual?.includes(d.color));
const isPerson = isWearer;

/** The things somebody has on in the picture that the drawing hasn't got as they are, and what it has that they don't. */
function wornWrong(p: Placed, d: Placed | undefined): { missing: Garment[]; extra: Garment[] } {
  return { missing: wornIn(p.wear).filter((g) => d?.wear?.[g] !== p.wear![g]), extra: p.wear ? wornIn(d?.wear).filter((g) => p.wear![g] === undefined) : [] };
}

/**
 * The learner's picture against the friend's drawing: how many of the things to say are the same, each thing somebody has on
 * one of them, and what isn't, in the picture's order. A thing somewhere on the floor is right wherever it is on it, and one still
 * waiting for its place isn't.
 */
export function compare(picture: readonly Placed[], drawing: readonly Placed[]): { same: number; of: number; off: Off[] } {
  const drawn = (id: ThingId) => drawing.find((x) => x.thing === id);
  // A white wall is nothing to say, until the friend has been told that it's pink.
  const say = [...toSay(picture), ...picture.filter((p) => isGround(p.thing) && !isScene(p.thing) && !p.color && !sameColor(p, drawn(p.thing) ?? p))];
  const under = underIn(picture);
  let right = 0, of = 0;
  const off = say.flatMap((p): Off[] => {
    const d = drawn(p.thing);
    const color = !d || sameColor(p, d);
    const what = !d ? 'missing' : d.waiting || d.place !== p.place || d.of !== p.of ? 'where' : !color || stateOf(d) !== stateOf(p) ? 'looks' : null;
    const { missing, extra } = wornWrong(p, d);
    const worn = wornFact(p, missing) ?? (d && wornFact(d, extra, true));
    of += 1 + wornIn(p.wear).length;
    right += (what ? 0 : 1) + wornIn(p.wear).length - missing.length;
    return [
      // Given a color it hasn't got, it's said with the one it has.
      ...(what ? [{ thing: p.thing, what, said: factOf(color ? p : { ...p, color: p.color ?? THINGS[p.thing].usual?.[0] }, under) } as const] : []),
      ...(worn ? [{ thing: p.thing, what: 'wears', said: worn } as const] : []),
    ];
  });
  // A table drawn only because the cat was said to be on it isn't a second mistake: where the cat is already says so.
  const blamed = new Set(off.flatMap((o) => drawn(o.thing)?.of ?? []));
  // Nor is a wall painted where the picture has a beach.
  const elsewhere = off.some((o) => isGround(o.thing));
  const extra = drawing.filter((d) => !picture.some((p) => p.thing === d.thing) && !blamed.has(d.thing) && !(elsewhere && isGround(d.thing)));
  return { same: right, of, off: [...off, ...extra.map((d): Off => ({ thing: d.thing, what: 'extra', said: noneOf(d.thing) }))] };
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
  return { things: picture.things, waits: true, last: { ...how, off: [...new Set(off.map((o) => o.thing))] } };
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
export const asSent = (things: readonly Placed[]) => things.map((p) => ({ thing: p.thing, place: p.place ?? ('' as const), of: p.of ?? '', state: p.state ?? '', color: p.color ?? '', ...(p.waiting ? { waiting: true } : {}), ...(wornIn(p.wear).length ? { wear: p.wear } : {}) }));

/**
 * What a turn is sent of it: how much there is to say and how much of that has been told, and what the friend has drawn, with what
 * waits for a place and which of it has a color still to say. Only what has an answer is asked about: a friend who asked where a
 * dog was that was already in its place left the learner nothing to say. A server asks for no clothes and no color of the room from an
 * app that can't draw them (`draws`). Nothing says what the answer is, since a friend who
 * knew the picture would draw it whatever was said.
 */
export function pictureSent(picture: ToldPicture, drawing: readonly Placed[]) {
  const say = toSay(picture.things), drawn = (id: ThingId) => drawing.some((d) => d.thing === id);
  const has = (id: ThingId) => drawing.find((d) => d.thing === id);
  // What they have on is one more thing to tell of somebody, until all of it has been.
  const dressed = picture.things.filter((p) => p.wear), bare = dressed.filter((p) => wornIn(p.wear).some((g) => has(p.thing)?.wear?.[g] === undefined));
  return {
    draws: DRAWS,
    things: say.length + dressed.length,
    again: !!picture.last,
    drawing: asSent(drawing),
    // One drawn for something else was told too: that it isn't in the picture is the learner's to notice.
    told: say.filter((p) => drawn(p.thing)).length + drawing.filter((d) => !picture.things.some((p) => p.thing === d.thing)).length + dressed.length - bare.length,
    uncolored: [...drawing.filter((d) => !d.color && picture.things.some((p) => p.thing === d.thing && p.color)).map((d) => d.thing), ...say.filter((p) => isGround(p.thing) && !isScene(p.thing) && !drawn(p.thing)).map((p) => p.thing)],
    undressed: bare.filter((p) => drawn(p.thing)).map((p) => p.thing),
    // Somewhere outside: where that is, and the weather, until they're told.
    unplaced: picture.things.some((p) => isScene(p.thing)) && !drawing.some((d) => isScene(d.thing)),
    weather: picture.things.some((p) => isWeather(p.thing)) && !drawing.some((d) => isWeather(d.thing)),
  };
}

/** What the feedback is sent besides: what it shows, and what the drawing has wrong. */
export const pictureAnswer = (picture: ToldPicture, drawing: readonly Placed[]) => ({
  shows: toSay(picture.things).flatMap((p) => factsOf(p, underIn(picture.things))),
  off: compare(picture.things, drawing).off.map((o) => o.said),
});

// ==== reading one back ====

const oneOf = <T extends string>(xs: readonly T[], v: unknown): T | undefined => xs.find((x) => x === v);

/** What somebody has on, as it was saved, keeping only what this app has. */
function readWear(v: unknown): Wear | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  return Object.fromEntries(GARMENTS.flatMap((g) => { const c = (v as Record<string, unknown>)[g]; return c === '' || oneOf(COLORS, c) ? [[g, c]] : []; }));
}

/** A thing's look and place as they were saved or sent, keeping only what it can have. */
function readThing(v: unknown): (Change & { at?: number; wear?: Wear }) | null {
  const r = v as Record<string, unknown> | null;
  if (!r || !isThing(r.thing)) return null;
  const { states, usual, wears } = THINGS[r.thing];
  const garment = wears && oneOf(GARMENTS, r.garment);
  // A garment this app doesn't have isn't something to take the person out for.
  if (r.garment && !garment) return null;
  const state = states && oneOf(states, r.state), color = usual || garment ? oneOf(COLORS, r.color) : undefined, wear = wears && readWear(r.wear);
  const place = r.place === 'floor' ? 'floor' as const : oneOf(RELATIONS, r.place);
  const at = typeof r.at === 'number' && Number.isFinite(r.at) ? { at: r.at } : {};
  const there = place && place !== 'floor' && isThing(r.of) && canBe(r.thing, place, r.of) ? { place, of: r.of } : place === 'floor' ? { place } : {};
  return { thing: r.thing, ...(garment ? { garment } : {}), ...(state ? { state } : {}), ...(color ? { color } : {}), ...at, ...there, ...(r.gone === true ? { gone: true } : {}), ...(wear ? { wear } : {}) };
}

/** A turn's `draw`, leaving out what this app has no drawing for (a newer server's). */
export const readChanges = (v: unknown): Change[] => (Array.isArray(v) ? v : []).flatMap((x) => readThing(x) ?? []);

/** A picture's things as they were saved, or undefined when they aren't that. */
export function readThings(v: unknown): Placed[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const read = v.map(readThing);
  return !read.length || read.some((p) => !p || p.gone || p.garment || p.place === 'floor') ? undefined : (read as Placed[]);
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
