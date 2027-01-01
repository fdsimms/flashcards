import { THINGS as ROOM_THINGS, type ThingId as RoomThing } from '../../reader/picture/things';
import drawn from './cast.json';

/**
 * What can be in a Picture card's picture (deal.ts): animals, people and things, and the places they're on, under or in.
 * Each is known by its English, so one drawing is for the word of every language. Things are the drawings on the cards
 * themselves (`npm run catalog:cast` copies the ones named here, with what each covers of its box, into cast.json), and
 * can be swapped for one another: whatever there's a word for stands wherever there's room. The pictures are silly on
 * purpose, e.g. a horse on a car (the owner's choice, 1 January 2027, over only things that go together). Pure data, tested.
 */

/** Where one thing is by another. */
export type Relation = 'on' | 'under' | 'in';
export const RELATIONS: readonly Relation[] = ['on', 'under', 'in'];

export interface Thing {
  /** As a sentence names it: "cat", "shoes". */
  english: string;
  /** Named in the plural: "What are these?" */
  many?: true;
  /** Other meanings a card for it may have. */
  also?: readonly string[];
  /** How tall it stands in the picture. */
  height: number;
  /** It sits up in a tree, never on the ground or on furniture. */
  perches?: true;
}

/** A thing the room pictures have too (reader/picture/things.ts), by the same names. */
const named = (id: RoomThing) => ({ english: ROOM_THINGS[id].english, ...(ROOM_THINGS[id].many ? { many: true as const } : {}), also: ROOM_THINGS[id].also });

const THING_LIST = {
  cat: { ...named('cat'), height: 46 },
  dog: { ...named('dog'), height: 50 },
  bird: { english: 'bird', height: 40, perches: true },
  owl: { english: 'owl', height: 44, perches: true },
  horse: { english: 'horse', height: 72 },
  buffalo: { english: 'buffalo', also: ['water buffalo'], height: 66 },
  elephant: { english: 'elephant', height: 76 },
  monkey: { english: 'monkey', height: 50 },
  tiger: { english: 'tiger', height: 52 },
  rabbit: { english: 'rabbit', also: ['bunny', 'hare'], height: 46 },
  turtle: { english: 'turtle', also: ['tortoise'], height: 34 },
  snake: { english: 'snake', height: 42 },
  cow: { english: 'cow', height: 66 },
  goat: { english: 'goat', height: 58 },
  sheep: { english: 'sheep', height: 50 },
  fox: { english: 'fox', height: 50 },
  bear: { english: 'bear', height: 62 },
  lion: { english: 'lion', height: 60 },
  donkey: { english: 'donkey', height: 66 },
  mouse: { english: 'mouse', height: 36 },
  girl: { english: 'girl', height: 72 },
  boy: { english: 'boy', height: 72 },
  shoes: { ...named('shoes'), height: 26 },
  umbrella: { ...named('umbrella'), height: 54 },
  gift: { ...named('gift'), height: 42 },
  watermelon: { english: 'watermelon', height: 32 },
  pillow: { ...named('pillow'), height: 30 },
  hat: { ...named('hat'), height: 30 },
} as const satisfies Record<string, Thing>;

export type ThingId = keyof typeof THING_LIST;
export const THINGS: Readonly<Record<ThingId, Thing>> = THING_LIST;
export const THING_IDS = Object.keys(THING_LIST) as ThingId[];

/** Room for one thing: the middle of its base from the place's own, in the place's own units, and the tallest and widest that fits, in the picture's. */
interface Hold {
  x: number;
  y: number;
  tallest: number;
  widest?: number;
  /** The top of what's in front of it, in the place's units: something low stands higher, so it isn't hidden. */
  lip?: number;
  /** What couldn't be told there: a green snake in a green tree, a hat with its brim out of sight in the basket. */
  not?: readonly ThingId[];
}

export type Stage = 'room' | 'outside';

export interface Place {
  english: string;
  /** Where it can stand. */
  stages: readonly Stage[];
  scale: number;
  /** Its drawing's width and height, before `scale`. A card's drawing is measured (`sizeOf`). */
  size?: readonly [number, number];
  holds: Partial<Record<Relation, Hold>>;
}

const IN = ['room'] as const, OUT = ['outside'] as const, EITHER = ['room', 'outside'] as const;

const PLACE_LIST = {
  bed: { english: 'bed', stages: IN, scale: 1, size: [156, 110], holds: { on: { x: 0, y: -62, tallest: 80 }, under: { x: 4, y: 0, tallest: 46 } } },
  table: { english: 'table', stages: IN, scale: 1, size: [132, 82], holds: { on: { x: 0, y: -71, tallest: 80 }, under: { x: 0, y: -1, tallest: 58 } } },
  chair: { english: 'chair', stages: EITHER, scale: .98, size: [60, 98], holds: { on: { x: 0, y: -41, tallest: 74 }, under: { x: 0, y: 1, tallest: 36, widest: 54 } } },
  fridge: { english: 'refrigerator', stages: IN, scale: .9, size: [60, 132], holds: { on: { x: 0, y: -130, tallest: 74 } } },
  basket: { english: 'basket', stages: EITHER, scale: 1, size: [78, 76], holds: { in: { x: 0, y: -18, tallest: 56, widest: 62, lip: -30, not: ['hat', 'umbrella'] } } },
  tree: { english: 'tree', stages: OUT, scale: 1.32, holds: { on: { x: 2, y: -66, tallest: 50, not: ['snake'] }, under: { x: -18, y: 6, tallest: 76 } } },
  house: { english: 'house', stages: OUT, scale: 1.1, holds: { on: { x: 0, y: -109, tallest: 66 } } },
  car: { english: 'car', stages: OUT, scale: 1.02, holds: { on: { x: 0, y: -83, tallest: 76 } } },
} as const satisfies Record<string, Place>;

export type PlaceId = keyof typeof PLACE_LIST;
export const PLACES: Readonly<Record<PlaceId, Place>> = PLACE_LIST;
export const PLACE_IDS = Object.keys(PLACE_LIST) as PlaceId[];

/** Anything a question can be about. */
export type SeenId = ThingId | PlaceId;
export const isPlace = (id: SeenId): id is PlaceId => Object.hasOwn(PLACE_LIST, id);
export const isThing = (id: SeenId): id is ThingId => !isPlace(id);
/** Whether a stored question names something this version still draws. */
export const isSeen = (id: unknown): id is SeenId => typeof id === 'string' && (Object.hasOwn(THING_LIST, id) || Object.hasOwn(PLACE_LIST, id));

/** A card's drawing (noteIcon.ts), and what it covers of its own box: x, y, width and height. */
export interface Drawn { drawing: string; box: readonly number[] }
const DRAWN: Readonly<Record<string, Drawn>> = drawn;
/** The places drawn with the card for their word. The others are the room pictures' furniture. */
const DRAWN_PLACES: readonly PlaceId[] = ['tree', 'house', 'car'];
/** Every card drawing the pictures use, by its name in the drawings. */
export const CAST_IDS: readonly SeenId[] = [...THING_IDS, ...DRAWN_PLACES];
export const drawingOf = (id: SeenId): Drawn | undefined => DRAWN[id];

/** What something takes up in the picture, in its own units. */
export function sizeOf(id: SeenId): { width: number; height: number } {
  const [, , w, h] = DRAWN[id]?.box ?? [];
  if (isPlace(id)) {
    const { size, scale } = PLACES[id];
    const [width, height] = size ?? [w!, h!];
    return { width: width * scale, height: height * scale };
  }
  return { width: (w! * THINGS[id].height) / h!, height: THINGS[id].height };
}

/** Pairs never in one picture: each can be taken for the other. */
const ALIKE: readonly (readonly ThingId[])[] = [['bird', 'owl'], ['cow', 'buffalo']];
export const alike = (a: ThingId, b: ThingId): boolean => ALIKE.some((pair) => pair.includes(a) && pair.includes(b));

/** Whether `thing` has room on, under or in `of`. */
export function fits(thing: ThingId, relation: Relation, of: PlaceId): boolean {
  const hold = PLACES[of].holds[relation], { width, height } = sizeOf(thing);
  return !!hold && height <= hold.tallest && width <= (hold.widest ?? Infinity) && !hold.not?.includes(thing);
}

/** Whether it belongs there too: what perches does so only in a tree. */
export const sits = (thing: ThingId, relation: Relation, of: PlaceId): boolean => fits(thing, relation, of) && (!THINGS[thing].perches || (of === 'tree' && relation === 'on'));

const WITH_AN = /^[aeiou]/;
/** Something as a question or a correction names it: "a cat", "an owl", "shoes". */
export const aThing = (id: SeenId): string => {
  const { english } = isPlace(id) ? PLACES[id] : THINGS[id];
  return isMany(id) ? english : `${WITH_AN.test(english) ? 'an' : 'a'} ${english}`;
};
export const isMany = (id: SeenId): boolean => !isPlace(id) && !!THINGS[id].many;
export const englishOf = (id: SeenId): string => (isPlace(id) ? PLACES[id] : THINGS[id]).english;
/** "under the bed", "in the tree". */
export const spotInEnglish = (relation: Relation, of: PlaceId): string => `${of === 'tree' && relation === 'on' ? 'in' : relation} the ${englishOf(of)}`;
/** "The cat is under the bed.", "The bird is in the tree." */
export const inEnglish = (thing: ThingId, relation: Relation, of: PlaceId): string => `The ${englishOf(thing)} ${isMany(thing) ? 'are' : 'is'} ${spotInEnglish(relation, of)}.`;
