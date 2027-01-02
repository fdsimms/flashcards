// What can be in a picture to describe (picture.ts), each with the words it's known by, what can be said about it and
// what it holds. The server is given the same list (server/reader picture_catalog.json, `npm run catalog:picture`), so
// the other person can only draw what the phone can. Pure data, tested.

export type Color = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'pink' | 'brown' | 'black' | 'gray' | 'white';
export const COLORS: readonly Color[] = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'brown', 'black', 'gray', 'white'];

/** Where one thing is by another. Beside isn't one: it's too rough to compare, so a thing beside another is on the floor. */
export type Relation = 'on' | 'under' | 'in';
export const RELATIONS: readonly Relation[] = ['on', 'under', 'in'];

/** What a person can have on, each in any color. A shirt, a hat and shoes are also things of their own. */
export const GARMENTS = ['shirt', 'dress', 'pants', 'shorts', 'skirt', 'hat', 'glasses', 'shoes'] as const;
export type Garment = (typeof GARMENTS)[number];
/** What somebody has on and its color, or '' for one whose color nobody has said. */
export type Wear = Partial<Record<Garment, Color | ''>>;
/** What can't be worn with each: putting one on takes the others off. */
export const INSTEAD_OF: Record<Garment, readonly Garment[]> = {
  shirt: ['dress'], dress: ['shirt', 'pants', 'shorts', 'skirt'], pants: ['dress', 'shorts', 'skirt'], shorts: ['dress', 'pants', 'skirt'], skirt: ['dress', 'pants', 'shorts'],
  hat: [], glasses: [], shoes: [],
};
/** Somebody with one more thing on, or one they have on in another color. */
export const putOn = (wear: Wear, garment: Garment, color?: Color): Wear =>
  ({ ...Object.fromEntries(Object.entries(wear).filter(([g]) => !INSTEAD_OF[garment].includes(g as Garment))), [garment]: color ?? wear[garment] ?? '' });
/** What they have on, always in the same order. */
export const wornIn = (wear: Wear | undefined): Garment[] => GARMENTS.filter((g) => wear?.[g] !== undefined);

/**
 * Which drawings this app has, sent with a picture being described so the friend never draws what an older app can't: 2 added
 * clothes, the colors of the wall and the floor, and the things marked `since: 2`. Count up with each set of new things.
 */
export const DRAWS = 2;

/** How a thing looks: only what it can be (`Thing.states`, `Thing.usual`). */
export interface Look {
  state?: string;
  color?: Color;
}

/** Room for things on, under or in a thing, in its own drawing's units: they stand along `y`, spread over `half` each way. */
interface Hold {
  y: number;
  half: number;
}

export interface Thing {
  /** As a sentence names it: "cat", "flowers". */
  english: string;
  /** Named in the plural: "The shoes are under the bed." */
  many?: true;
  /** Other meanings a card for it may have. */
  also?: readonly string[];
  /** Its drawing's width and height, before `scale`. */
  size: readonly [number, number];
  /** Sizes that a state changes. */
  sizes?: Readonly<Record<string, readonly [number, number]>>;
  /** Its size in the room, where a glass is smaller than a table. */
  scale: number;
  /** Where it goes when nothing says: on the wall, against it, or on the floor in front. `x` is its place when that's free. */
  stands: { on: 'wall' | 'back' | 'floor'; x: number; y: number };
  /** What it can be, the one it's drawn as until something is said first; a person's face says nothing until then. */
  states?: readonly string[];
  /**
   * What the colors it's drawn in when nobody has said one can be called, the nearest first. A picture only gives it a color
   * that isn't one of these, so a green cat is something to say and an orange one needn't be. Nothing for people: a color
   * said of somebody is of what they have on.
   */
  usual?: readonly Color[];
  holds?: Partial<Record<Relation, Hold>>;
  /** Furniture and people: never on, under or in something else. */
  fixed?: true;
  /** Has clothes on (`GARMENTS`). */
  wears?: true;
  /** The first `DRAWS` that had it, after 1. */
  since?: number;
}

const ANIMAL = { sizes: { sleeping: [76, 46], running: [104, 62] } as const, states: ['sitting', 'sleeping', 'running'] } as const;
const PERSON = { size: [66, 146], scale: .98, fixed: true, wears: true, states: ['smiling', 'surprised', 'sad'] } as const;
const floor = (x: number) => ({ on: 'floor', x, y: 208 }) as const;
const back = (x: number, y = 190) => ({ on: 'back', x, y }) as const;
const wall = (x: number, y: number) => ({ on: 'wall', x, y }) as const;
const NEW = { since: 2 } as const;

const LIST = {
  table: { english: 'table', size: [134, 82], scale: 1, stands: back(268), fixed: true, holds: { on: { y: -73, half: 62 }, under: { y: -3, half: 46 } } },
  bed: { english: 'bed', size: [156, 110], scale: 1, stands: back(254), fixed: true, holds: { on: { y: -67, half: 46 }, under: { y: -2, half: 56 } } },
  chair: { english: 'chair', size: [62, 98], scale: 1, stands: back(124, 192), fixed: true, holds: { on: { y: -43, half: 20 }, under: { y: -2, half: 20 } } },
  fridge: { english: 'refrigerator', also: ['fridge'], size: [62, 132], scale: .96, stands: back(116), fixed: true },
  fan: { english: 'fan', also: ['electric fan'], size: [60, 108], scale: .9, stands: back(116), fixed: true },
  door: { english: 'door', size: [64, 128], scale: 1, stands: { on: 'wall', x: 48, y: 154 }, fixed: true, states: ['closed', 'open'] },
  window: { english: 'window', size: [92, 80], scale: .92, stands: { on: 'wall', x: 170, y: 92 }, fixed: true },
  tv: { english: 'TV', also: ['television', 'tv set'], size: [90, 62], scale: .8, stands: { on: 'wall', x: 262, y: 84 } },
  man: { english: 'man', ...PERSON, stands: back(114, 200) },
  woman: { english: 'woman', also: ['lady'], ...PERSON, stands: back(114, 200) },
  cat: { english: 'cat', size: [76, 72], scale: .86, stands: floor(196), ...ANIMAL },
  dog: { english: 'dog', size: [80, 66], scale: .9, stands: floor(196), ...ANIMAL },
  basket: { english: 'basket', size: [80, 76], scale: .74, stands: floor(178), holds: { in: { y: -20, half: 26 } } },
  bowl: { english: 'bowl', size: [94, 58], scale: .56, stands: floor(178), holds: { in: { y: -28, half: 22 } } },
  plate: { english: 'plate', also: ['dish'], size: [94, 36], scale: .58, stands: floor(178), holds: { on: { y: -14, half: 28 } } },
  noodles: { english: 'noodles', many: true, also: ['noodle', 'noodle soup', 'rice noodles'], size: [94, 71], scale: .56, stands: floor(178) },
  egg: { english: 'eggs', many: true, also: ['egg'], size: [74, 48], scale: .44, stands: floor(178) },
  shrimp: { english: 'shrimp', also: ['prawn'], size: [78, 68], scale: .46, stands: floor(178) },
  lime: { english: 'limes', many: true, also: ['lime'], size: [82, 42], scale: .46, stands: floor(178) },
  banana: { english: 'bananas', many: true, also: ['banana'], size: [78, 50], scale: .52, stands: floor(178) },
  mango: { english: 'mango', size: [76, 66], scale: .46, stands: floor(178) },
  glass: { english: 'glass', also: ['drinking glass'], size: [46, 64], scale: .6, stands: floor(178) },
  book: { english: 'book', size: [44, 58], scale: .68, stands: floor(178) },
  flowers: { english: 'flowers', many: true, also: ['flower'], size: [54, 72], scale: .72, stands: floor(178) },
  gift: { english: 'gift', also: ['present'], size: [58, 60], scale: .66, stands: floor(178) },
  bag: { english: 'bag', also: ['paper bag', 'sack'], size: [52, 62], scale: .72, stands: floor(178) },
  hat: { english: 'hat', also: ['cap'], size: [78, 40], scale: .68, stands: floor(178) },
  shoes: { english: 'shoes', many: true, also: ['shoe', 'pair of shoes'], size: [70, 36], scale: .78, stands: floor(178) },
  shirt: { english: 'shirt', also: ['t-shirt'], size: [70, 78], scale: .62, stands: floor(178) },
  umbrella: { english: 'umbrella', size: [86, 86], scale: .84, stands: floor(178) },
  pillow: { english: 'pillow', also: ['cushion'], size: [54, 28], scale: .9, stands: floor(178) },
  // Drawn as on their cards (roomDrawings.json), whose sizes these are.
  sofa: { english: 'sofa', also: ['couch'], size: [116, 81], scale: 1.25, stands: back(240, 192), fixed: true, holds: { on: { y: -33, half: 36 } }, ...NEW },
  closet: { english: 'closet', also: ['wardrobe'], size: [112, 114], scale: 1.12, stands: back(90, 188), fixed: true, ...NEW },
  washer: { english: 'washing machine', also: ['washer'], size: [90, 109], scale: .88, stands: back(100), fixed: true, ...NEW },
  lamp: { english: 'lamp', size: [106, 111], scale: .62, stands: floor(178), ...NEW },
  clock: { english: 'clock', also: ['wall clock'], size: [110, 110], scale: .44, stands: wall(90, 70), ...NEW },
  mirror: { english: 'mirror', size: [86, 112], scale: .62, stands: wall(200, 100), ...NEW },
  painting: { english: 'painting', also: ['picture'], size: [114, 112], scale: .6, stands: wall(130, 90), ...NEW },
  box: { english: 'box', also: ['cardboard box'], size: [116, 92], scale: .68, stands: floor(178), holds: { in: { y: -38, half: 26 } }, ...NEW },
  girl: { english: 'girl', size: [92, 110], scale: .94, stands: back(160, 202), fixed: true, ...NEW },
  boy: { english: 'boy', size: [66, 114], scale: .94, stands: back(160, 202), fixed: true, ...NEW },
  baby: { english: 'baby', size: [90, 115], scale: .56, stands: floor(178), ...NEW },
  rabbit: { english: 'rabbit', also: ['bunny'], size: [98, 113], scale: .54, stands: floor(196), ...NEW },
  chicken: { english: 'chicken', also: ['hen'], size: [106, 111], scale: .54, stands: floor(196), ...NEW },
  pig: { english: 'pig', size: [106, 96], scale: .72, stands: floor(196), ...NEW },
  monkey: { english: 'monkey', size: [97, 114], scale: .68, stands: floor(196), ...NEW },
  // Too big to be on or under anything.
  elephant: { english: 'elephant', size: [116, 100], scale: 1.05, stands: floor(196), fixed: true, ...NEW },
  turtle: { english: 'turtle', also: ['tortoise'], size: [121, 80], scale: .54, stands: floor(196), ...NEW },
  mouse: { english: 'mouse', size: [107, 104], scale: .38, stands: floor(196), ...NEW },
  apple: { english: 'apple', size: [107, 112], scale: .3, stands: floor(178), ...NEW },
  watermelon: { english: 'watermelon', size: [112, 78], scale: .44, stands: floor(178), ...NEW },
  pineapple: { english: 'pineapple', size: [75, 114], scale: .44, stands: floor(178), ...NEW },
  cake: { english: 'cake', size: [110, 107], scale: .44, stands: floor(178), ...NEW },
  coffee: { english: 'coffee', size: [105, 93], scale: .38, stands: floor(178), ...NEW },
  milk: { english: 'milk', size: [102, 110], scale: .42, stands: floor(178), ...NEW },
  backpack: { english: 'backpack', size: [94, 112], scale: .5, stands: floor(178), ...NEW },
  ball: { english: 'ball', size: [107, 106], scale: .4, stands: floor(178), ...NEW },
  doll: { english: 'doll', size: [101, 101], scale: .48, stands: floor(178), ...NEW },
  newspaper: { english: 'newspaper', size: [104, 106], scale: .42, stands: floor(178), ...NEW },
  computer: { english: 'computer', size: [110, 109], scale: .56, stands: floor(178), ...NEW },
  // The room itself, each as big as what's drawn of it (layout.ts). Only a color can be said of them.
  wall: { english: 'wall', size: [340, 154], scale: 1, stands: wall(170, 154), fixed: true, ...NEW },
  floor: { english: 'floor', size: [340, 60], scale: 1, stands: { on: 'floor', x: 170, y: 214 }, fixed: true, ...NEW },
} as const satisfies Record<string, Thing>;

export type ThingId = keyof typeof LIST;
/** What has a drawing: every thing, and the halves drawn behind and in front of what's in it. */
export type PartId = Exclude<ThingId, 'basket' | 'box' | 'wall' | 'floor'> | 'bowlFront' | 'basketBack' | 'basketFront' | 'boxBack' | 'boxFront';
/** Whether it's the room itself, which everything else is in front of. */
export const isGround = (id: ThingId): id is 'wall' | 'floor' => id === 'wall' || id === 'floor';
/** What a word can be for: a thing, or something only ever worn. */
export type WordId = ThingId | Garment;
/** And what a word somebody knows can be, when a picture is made. */
export type KnownWord = WordId | Color;
/** Who has clothes on. */
export type Wearer = 'man' | 'woman';
/** One thing somebody in a picture has on, picked by itself: "man.shirt". */
export type WornId = `${Wearer}.${Garment}`;
export const wornBy = (who: ThingId, garment: Garment): WornId => `${who as Wearer}.${garment}`;
/** Whose it is and what, or null for anything else. */
export function asWorn(v: unknown): { who: Wearer; garment: Garment } | null {
  const [who, garment, more] = typeof v === 'string' ? v.split('.') : [];
  return (who === 'man' || who === 'woman') && GARMENTS.some((g) => g === garment) && more === undefined ? { who, garment: garment as Garment } : null;
}
export const isWorn = (v: unknown): v is WornId => !!asWorn(v);
/** Somebody, who is asked about with the English word: nobody says "What's this called?" of a person. */
const PEOPLE: readonly ThingId[] = ['man', 'woman', 'girl', 'boy', 'baby'];
export const isSomebody = (id: ThingId): boolean => PEOPLE.includes(id);
/** The words for what a person has on that aren't also a thing's. */
const WORN: Record<Exclude<Garment, ThingId>, Pick<Thing, 'english' | 'many' | 'also'>> = {
  dress: { english: 'dress' }, skirt: { english: 'skirt' }, pants: { english: 'pants', many: true, also: ['trousers', 'pair of pants', 'pair of trousers'] },
  shorts: { english: 'shorts', many: true }, glasses: { english: 'glasses', many: true, also: ['eyeglasses', 'spectacles'] },
};

/** See `Thing.usual`. */
const USUAL: Partial<Record<ThingId, readonly Color[]>> = {
  table: ['brown', 'orange'], bed: ['blue', 'brown'], chair: ['orange', 'red', 'brown'], fridge: ['green', 'blue', 'white'], fan: ['green', 'blue', 'white'],
  door: ['white'], window: ['white'], tv: ['black', 'gray'], cat: ['orange'], dog: ['white', 'brown'], basket: ['brown', 'orange', 'yellow'],
  bowl: ['white'], plate: ['white', 'blue'], noodles: ['yellow', 'white'], egg: ['brown', 'orange', 'white', 'yellow'], shrimp: ['orange', 'pink', 'red'],
  lime: ['green'], banana: ['yellow'], mango: ['yellow', 'orange'], glass: ['white', 'blue'], book: ['red'], flowers: ['red', 'pink', 'white'],
  gift: ['purple', 'blue'], bag: ['brown', 'orange'], hat: ['yellow', 'brown', 'white'], shoes: ['white'], shirt: ['white'], umbrella: ['red', 'white'], pillow: ['white', 'pink'],
  sofa: ['blue'], closet: ['brown', 'orange'], washer: ['white', 'gray'], lamp: ['yellow', 'orange'], clock: ['blue', 'white'], mirror: ['yellow', 'orange', 'brown', 'blue'],
  painting: ['brown', 'orange', 'yellow', 'green', 'blue'], box: ['brown', 'orange', 'yellow'], rabbit: ['white'], chicken: ['white'], pig: ['pink'], monkey: ['brown', 'orange'], elephant: ['gray', 'blue'],
  turtle: ['green', 'brown'], mouse: ['gray', 'white', 'pink'], apple: ['red'], watermelon: ['green', 'red'], pineapple: ['yellow', 'orange', 'green'], cake: ['pink', 'white', 'yellow'],
  coffee: ['white', 'brown'], milk: ['white', 'blue'], backpack: ['blue', 'yellow'], ball: ['red', 'yellow', 'blue', 'white', 'green'], doll: ['purple', 'orange'], newspaper: ['white', 'gray'],
  computer: ['gray', 'white', 'blue'], wall: ['white'], floor: ['white'],
};

export const THINGS: Record<ThingId, Thing> = Object.fromEntries(Object.entries(LIST).map(([id, t]) => [id, { ...t, ...(USUAL[id as ThingId] ? { usual: USUAL[id as ThingId] } : {}) }])) as Record<ThingId, Thing>;
export const THING_IDS = Object.keys(LIST) as ThingId[];
export const isThing = (id: unknown): id is ThingId => typeof id === 'string' && Object.hasOwn(LIST, id);

/** What the drawn things are named by on a card: their name here and the others it may have, in lower case. */
export const namesOf = (id: WordId): string[] => { const { english, also } = wordFor(id); return [english, ...(also ?? [])].map((n) => n.toLowerCase()); };
/** How a thing, or something worn, is named. */
export const wordFor = (id: WordId): Pick<Thing, 'english' | 'many' | 'also'> => (isThing(id) ? THINGS[id] : WORN[id]);
export const WORD_IDS: readonly WordId[] = [...new Set<WordId>([...THING_IDS, ...GARMENTS])];

/** One meaning off a card as those names are written: without its article. */
export const asName = (meaning: string): string => meaning.replace(/^(?:an?|the)\s+/, '');

/** Colors that make a thing look like another one: a purple mango is a plum. The friend still draws one when that's what they're told. */
const MISTAKEN: Partial<Record<ThingId, readonly Color[]>> = { lime: ['orange', 'yellow', 'purple', 'red'], mango: ['purple', 'red', 'green'] };
/** The colors a picture gives a thing: never one it has anyway. */
export const unusual = (id: ThingId): Color[] => { const { usual } = THINGS[id]; return usual ? COLORS.filter((c) => !usual.includes(c) && !MISTAKEN[id]?.includes(c)) : []; };

/**
 * Whether the friend needs to be told where a thing goes before it's in their drawing (picture.ts, `Placed.waiting`). Furniture,
 * people and what's on the wall have one place to be, so they go straight in.
 */
export const needsPlace = (id: ThingId): boolean => !THINGS[id].fixed && THINGS[id].stands.on !== 'wall';

/** Whether `thing` can be on, under or in `of`: it has the room, and nothing that holds things goes in another that isn't furniture, so nothing is ever inside itself. */
export function canBe(thing: ThingId, relation: Relation, of: ThingId): boolean {
  const it = THINGS[thing], holder = THINGS[of];
  return !it.fixed && !!holder.holds?.[relation] && (!!holder.fixed || !it.holds);
}
