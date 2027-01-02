// What can be in a picture to describe (picture.ts), each with the words it's known by, what can be said about it and
// what it holds. The server is given the same list (server/reader picture_catalog.json, `npm run catalog:picture`), so
// the other person can only draw what the phone can. Pure data, tested.

export type Color = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'pink' | 'brown' | 'black' | 'gray' | 'white';
export const COLORS: readonly Color[] = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'brown', 'black', 'gray', 'white'];

/** Where one thing is by another. Beside isn't one: it's too rough to compare, so a thing beside another is on the floor. */
export type Relation = 'on' | 'under' | 'in';
export const RELATIONS: readonly Relation[] = ['on', 'under', 'in'];

/** What a person can have on, each in any color, and a bag in their hand. A shirt, a hat, shoes and a bag are also things of their own. */
export const GARMENTS = ['shirt', 'dress', 'pants', 'shorts', 'skirt', 'jacket', 'tie', 'scarf', 'hat', 'glasses', 'socks', 'shoes', 'bag'] as const;
export type Garment = (typeof GARMENTS)[number];
/** What somebody has on and its color, or '' for one whose color nobody has said. */
export type Wear = Partial<Record<Garment, Color | ''>>;
/** What can't be worn with each: putting one on takes the others off. */
export const INSTEAD_OF: Record<Garment, readonly Garment[]> = {
  shirt: ['dress'], dress: ['shirt', 'pants', 'shorts', 'skirt'], pants: ['dress', 'shorts', 'skirt'], shorts: ['dress', 'pants', 'skirt'], skirt: ['dress', 'pants', 'shorts'],
  hat: [], glasses: [], shoes: [], jacket: [], tie: [], scarf: [], socks: [], bag: [],
};
/** The ones added since the first (`DRAWS`). */
export const GARMENT_SINCE: Partial<Record<Garment, number>> = { jacket: 3, tie: 3, scarf: 3, socks: 3, bag: 3 };
/** Somebody with one more thing on, or one they have on in another color. */
export const putOn = (wear: Wear, garment: Garment, color?: Color): Wear =>
  ({ ...Object.fromEntries(Object.entries(wear).filter(([g]) => !INSTEAD_OF[garment].includes(g as Garment))), [garment]: color ?? wear[garment] ?? '' });
/** What they have on, always in the same order. */
export const wornIn = (wear: Wear | undefined): Garment[] => GARMENTS.filter((g) => wear?.[g] !== undefined);

/**
 * Which drawings this app has, sent with a picture being described so the friend never draws what an older app can't: 2 added
 * clothes, the colors of the wall and the floor, and the things marked `since: 2`; 3 added everything outside, more to wear, and
 * the things marked `since: 3`. Count up with each set of new things.
 */
export const DRAWS = 3;

/** How a thing looks: only what it can be (`Thing.states`, `Thing.usual`). */
export interface Look {
  state?: string;
  color?: Color;
}

/** Room for things on, under or in a thing, in its own drawing's units: they stand along `y`, spread over `half` each way. */
interface Hold {
  y: number;
  half: number;
  /** In front of it, where being behind would hide it: under a tree is by its trunk. */
  front?: true;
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
  /** Said without "a": bread, corn. */
  some?: true;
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
  /** Only ever outside (`SCENES`), so its scale is its size there. Anything else is drawn smaller outside (layout.ts). */
  outdoors?: true;
  /** The first `DRAWS` that had it, after 1. */
  since?: number;
}

const ANIMAL = { sizes: { sleeping: [76, 46], running: [104, 62] } as const, states: ['sitting', 'sleeping', 'running'] } as const;
const PERSON = { size: [66, 146], scale: .98, fixed: true, wears: true, states: ['smiling', 'surprised', 'sad'] } as const;
const floor = (x: number) => ({ on: 'floor', x, y: 208 }) as const;
const back = (x: number, y = 190) => ({ on: 'back', x, y }) as const;
const wall = (x: number, y: number) => ({ on: 'wall', x, y }) as const;
/** On the road, and along the far side of it. */
const street = (x: number) => ({ on: 'floor', x, y: 206 }) as const, far = (x: number) => back(x, 152);
const NEW = { since: 2 } as const, NEWER = { since: 3 } as const, OUT = { since: 3, outdoors: true } as const;
const sky = (x: number, y: number) => ({ on: 'wall', x, y }) as const;
const PLACE = { size: [340, 76], scale: 1, stands: { on: 'floor', x: 170, y: 214 }, fixed: true, ...OUT } as const;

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
  milk: { english: 'milk', some: true, size: [102, 110], scale: .42, stands: floor(178), ...NEW },
  backpack: { english: 'backpack', size: [94, 112], scale: .5, stands: floor(178), ...NEW },
  ball: { english: 'ball', size: [107, 106], scale: .4, stands: floor(178), ...NEW },
  doll: { english: 'doll', size: [101, 101], scale: .48, stands: floor(178), ...NEW },
  newspaper: { english: 'newspaper', size: [104, 106], scale: .42, stands: floor(178), ...NEW },
  computer: { english: 'computer', size: [110, 109], scale: .56, stands: floor(178), ...NEW },
  armchair: { english: 'armchair', size: [100, 105], scale: 1.05, stands: back(90, 192), fixed: true, holds: { on: { y: -44, half: 16 } }, ...NEWER },
  shelf: { english: 'shelf', also: ['bookshelf'], size: [114, 93], scale: .72, stands: wall(200, 92), ...NEWER },
  stove: { english: 'stove', also: ['cooker'], size: [98, 98], scale: .98, stands: back(100), fixed: true, holds: { on: { y: -90, half: 22 } }, ...NEWER },
  trashcan: { english: 'trash can', also: ['garbage can', 'trash bin', 'bin', 'wastebasket'], size: [88, 114], scale: .56, stands: floor(178), ...NEWER },
  ladder: { english: 'ladder', size: [56, 106], scale: 1.1, stands: back(60), fixed: true, ...NEWER },
  broom: { english: 'broom', size: [97, 110], scale: .74, stands: floor(178), ...NEWER },
  pot: { english: 'pot', also: ['cooking pot', 'saucepan'], size: [118, 86], scale: .44, stands: floor(178), ...NEWER },
  bottle: { english: 'bottle', size: [50, 113], scale: .44, stands: floor(178), ...NEWER },
  towel: { english: 'towel', size: [120, 108], scale: .5, stands: wall(200, 110), ...NEWER },
  alarmclock: { english: 'alarm clock', size: [120, 105], scale: .4, stands: floor(178), ...NEWER },
  oranges: { english: 'oranges', many: true, also: ['orange'], size: [113, 106], scale: .36, stands: floor(178), ...NEWER },
  tomato: { english: 'tomato', size: [107, 104], scale: .3, stands: floor(178), ...NEWER },
  corn: { english: 'corn', some: true, size: [95, 111], scale: .38, stands: floor(178), ...NEWER },
  grapes: { english: 'grapes', many: true, also: ['grape'], size: [92, 113], scale: .38, stands: floor(178), ...NEWER },
  bread: { english: 'bread', some: true, size: [115, 55], scale: .46, stands: floor(178), ...NEWER },
  icecream: { english: 'ice cream', size: [73, 114], scale: .4, stands: floor(178), ...NEWER },
  durian: { english: 'durian', size: [108, 114], scale: .42, stands: floor(178), ...NEWER },
  beer: { english: 'beer', size: [105, 111], scale: .4, stands: floor(178), ...NEWER },
  suitcase: { english: 'suitcase', size: [95, 111], scale: .62, stands: floor(178), ...NEWER },
  telephone: { english: 'telephone', also: ['phone'], size: [106, 108], scale: .42, stands: floor(178), ...NEWER },
  violin: { english: 'violin', size: [91, 117], scale: .54, stands: floor(178), ...NEWER },
  wallet: { english: 'wallet', size: [110, 98], scale: .36, stands: floor(178), ...NEWER },
  tiger: { english: 'tiger', size: [95, 91], scale: .76, stands: floor(196), ...NEWER },
  snake: { english: 'snake', size: [106, 114], scale: .5, stands: floor(196), ...NEWER },
  bear: { english: 'bear', size: [90, 97], scale: .8, stands: floor(196), ...NEWER },
  grandmother: { english: 'grandmother', also: ['grandma', 'old woman'], ...PERSON, stands: back(114, 200), ...NEWER },
  grandfather: { english: 'grandfather', also: ['grandpa', 'old man'], ...PERSON, stands: back(114, 200), ...NEWER },
  // Outside.
  car: { english: 'car', size: [111, 85], scale: .84, stands: street(230), fixed: true, ...OUT },
  bus: { english: 'bus', size: [114, 98], scale: 1.02, stands: street(230), fixed: true, ...OUT },
  taxi: { english: 'taxi', also: ['cab'], size: [114, 98], scale: .84, stands: street(230), fixed: true, ...OUT },
  motorbike: { english: 'motorbike', also: ['motorcycle', 'scooter'], size: [113, 105], scale: .7, stands: street(230), fixed: true, ...OUT },
  bicycle: { english: 'bicycle', also: ['bike'], size: [109, 82], scale: .7, stands: street(230), fixed: true, ...OUT },
  tuktuk: { english: 'tuk-tuk', size: [113, 112], scale: .84, stands: street(230), fixed: true, ...OUT },
  house: { english: 'house', size: [112, 106], scale: 1.1, stands: far(70), fixed: true, ...OUT },
  store: { english: 'store', also: ['shop'], size: [114, 98], scale: 1.08, stands: far(190), fixed: true, ...OUT },
  school: { english: 'school', size: [122, 113], scale: 1.04, stands: far(80), fixed: true, ...OUT },
  hotel: { english: 'hotel', size: [92, 114], scale: 1.1, stands: far(80), fixed: true, ...OUT },
  tree: { english: 'tree', size: [106, 110], scale: 1.1, stands: back(70, 172), fixed: true, holds: { under: { y: 20, half: 34, front: true } }, ...OUT },
  bench: { english: 'bench', also: ['park bench'], size: [92, 62], scale: .96, stands: back(250, 182), fixed: true, holds: { on: { y: -28, half: 32 } }, ...OUT },
  cow: { english: 'cow', size: [115, 105], scale: .84, stands: floor(196), fixed: true, ...OUT },
  horse: { english: 'horse', size: [105, 110], scale: .92, stands: floor(196), fixed: true, ...OUT },
  goat: { english: 'goat', size: [108, 112], scale: .58, stands: floor(196), ...OUT },
  duck: { english: 'duck', size: [119, 107], scale: .42, stands: floor(196), ...OUT },
  dolphin: { english: 'dolphin', size: [115, 114], scale: .54, stands: back(250, 146), fixed: true, ...OUT },
  sun: { english: 'sun', also: ['sunny'], size: [112, 112], scale: .46, stands: sky(290, 66), fixed: true, ...OUT },
  moon: { english: 'moon', size: [62, 54], scale: .74, stands: sky(290, 60), fixed: true, ...OUT },
  cloud: { english: 'cloud', also: ['cloudy'], size: [92, 42], scale: .74, stands: sky(150, 44), fixed: true, ...OUT },
  // A dark cloud, which is what's picked, and it comes down over all of the picture (room.ts).
  rain: { english: 'rain', also: ['to rain', 'raining', 'rainy'], size: [92, 64], scale: .86, stands: sky(90, 64), fixed: true, ...OUT },
  // The room itself, each as big as what's drawn of it (layout.ts). Only a color can be said of them.
  wall: { english: 'wall', size: [340, 154], scale: 1, stands: wall(170, 154), fixed: true, ...NEW },
  floor: { english: 'floor', size: [340, 60], scale: 1, stands: { on: 'floor', x: 170, y: 214 }, fixed: true, ...NEW },
  // And outside: the sky, whose color can be said, and under it what place it is.
  sky: { english: 'sky', size: [340, 138], scale: 1, stands: wall(170, 138), fixed: true, ...OUT },
  street: { english: 'street', also: ['road'], ...PLACE },
  park: { english: 'park', ...PLACE },
  beach: { english: 'beach', size: [340, 106], scale: 1, stands: { on: 'floor', x: 170, y: 214 }, fixed: true, ...OUT },
  farm: { english: 'farm', ...PLACE },
} as const satisfies Record<string, Thing>;

export type ThingId = keyof typeof LIST;
/** What has a drawing: every thing, and the halves drawn behind and in front of what's in it. */
export type PartId = Exclude<ThingId, 'basket' | 'box' | Ground> | 'bowlFront' | 'basketBack' | 'basketFront' | 'boxBack' | 'boxFront';
/** The places outside a picture can be of. It's in one of them or in a room. */
export const SCENES = ['street', 'park', 'beach', 'farm'] as const;
export type Scene = (typeof SCENES)[number];
export const isScene = (id: ThingId): id is Scene => SCENES.some((s) => s === id);
/** Whether it's the room itself, or outside the sky and the place, which everything else is in front of. */
export type Ground = 'wall' | 'floor' | 'sky' | Scene;
export const isGround = (id: ThingId): id is Ground => id === 'wall' || id === 'floor' || id === 'sky' || isScene(id);
/** What's in a picture with each of these no more: it's in one place, and that's a room or outside. */
export const placeInstead = (id: ThingId): readonly ThingId[] =>
  (isScene(id) ? ['wall', 'floor', ...SCENES.filter((s) => s !== id)] : id === 'sky' ? ['wall', 'floor'] : id === 'wall' || id === 'floor' ? ['sky', ...SCENES] : []);
/** What a word can be for: a thing, or something only ever worn. */
export type WordId = ThingId | Garment;
/** And what a word somebody knows can be, when a picture is made. */
export type KnownWord = WordId | Color;
/** Who has clothes on. */
export const WEARERS = ['man', 'woman', 'grandmother', 'grandfather'] as const;
export type Wearer = (typeof WEARERS)[number];
export const isWearer = (id: string): id is Wearer => WEARERS.some((w) => w === id);
/** One thing somebody in a picture has on, picked by itself: "man.shirt". */
export type WornId = `${Wearer}.${Garment}`;
export const wornBy = (who: ThingId, garment: Garment): WornId => `${who as Wearer}.${garment}`;
/** Whose it is and what, or null for anything else. */
export function asWorn(v: unknown): { who: Wearer; garment: Garment } | null {
  const [who, garment, more] = typeof v === 'string' ? v.split('.') : [];
  return who !== undefined && isWearer(who) && GARMENTS.some((g) => g === garment) && more === undefined ? { who, garment: garment as Garment } : null;
}
export const isWorn = (v: unknown): v is WornId => !!asWorn(v);
/** Somebody, who is asked about with the English word: nobody says "What's this called?" of a person. */
const PEOPLE: readonly ThingId[] = [...WEARERS, 'girl', 'boy', 'baby'];
export const isSomebody = (id: ThingId): boolean => PEOPLE.includes(id);
/** The words for what a person has on that aren't also a thing's. */
const WORN: Record<Exclude<Garment, ThingId>, Pick<Thing, 'english' | 'many' | 'also'>> = {
  dress: { english: 'dress' }, skirt: { english: 'skirt' }, pants: { english: 'pants', many: true, also: ['trousers', 'pair of pants', 'pair of trousers'] },
  shorts: { english: 'shorts', many: true }, glasses: { english: 'glasses', many: true, also: ['eyeglasses', 'spectacles'] },
  jacket: { english: 'jacket', also: ['coat'] }, tie: { english: 'tie', also: ['necktie'] }, scarf: { english: 'scarf' }, socks: { english: 'socks', many: true, also: ['sock', 'pair of socks'] },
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
  armchair: ['orange', 'brown'], shelf: ['brown', 'orange'], stove: ['white', 'gray'], trashcan: ['gray', 'blue'], ladder: ['brown', 'orange', 'yellow'], broom: ['yellow', 'red', 'brown'], pot: ['blue'],
  bottle: ['green', 'blue'], towel: ['green', 'blue'], alarmclock: ['red'], oranges: ['orange'], tomato: ['red'], corn: ['yellow', 'green'], grapes: ['purple'], bread: ['brown', 'orange'],
  icecream: ['pink', 'white'], durian: ['green', 'yellow'], beer: ['yellow', 'orange'], suitcase: ['green', 'blue'], telephone: ['red'], violin: ['brown', 'orange'], wallet: ['brown'],
  tiger: ['orange'], snake: ['green'], bear: ['brown'], car: ['red'], bus: ['red'], taxi: ['yellow', 'green'], motorbike: ['red'], bicycle: ['red'], tuktuk: ['blue', 'yellow'], house: ['yellow', 'white', 'red'],
  store: ['yellow', 'orange', 'brown', 'white'], school: ['orange', 'red', 'brown'], hotel: ['yellow', 'orange', 'brown'], tree: ['green'], bench: ['brown', 'orange'], cow: ['white', 'black'], horse: ['brown'], goat: ['white'],
  duck: ['brown', 'green'], dolphin: ['blue', 'gray'], cloud: ['white'], sun: ['yellow', 'orange'], moon: ['yellow', 'white'], sky: ['blue'],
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
const MISTAKEN: Partial<Record<ThingId, readonly Color[]>> = { lime: ['orange', 'yellow', 'purple', 'red'], mango: ['purple', 'red', 'green'], oranges: ['green', 'yellow', 'red'], tomato: ['orange', 'yellow'], grapes: ['blue'], sun: ['black', 'white', 'gray'], moon: ['black'] };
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
