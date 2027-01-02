// The stalls to buy something at (docs/read-and-listen/architecture.md, Situations, "At a stall"): what's on each, where it
// stands, what it costs and what's settled before it's handed over. A new stall is an entry here with its drawings in
// stallParts.ts: the server is sent all of this with each turn (selling.ts), so it needs nothing of its own. Pure data, tested.
import type { Language } from '../api';
import type { FoodId } from './foods';
import type { Glass } from './orders';
import type { ThingId, WornId } from './things';

export type StallId = 'noodles' | 'clothes' | 'fruit';
export const STALL_IDS: readonly StallId[] = ['noodles', 'clothes', 'fruit'];
export const isStall = (v: unknown): v is StallId => STALL_IDS.some((id) => id === v);

/** The money each language's stalls take, as the seller is told it. Dollars in English, euros where the language has several countries' or theirs. */
export type Money = 'baht' | 'euros' | 'rubles' | 'zlotys' | 'kroner' | 'yen' | 'dollars';
export const MONEY: Record<Language, Money> = { th: 'baht', es: 'euros', de: 'euros', fr: 'euros', el: 'euros', ru: 'rubles', pl: 'zlotys', nb: 'kroner', ja: 'yen', en: 'dollars' };
/** One of it, for "1 euro". Baht and yen have no plural. */
const ONE: Record<Money, string> = { baht: 'baht', euros: 'euro', rubles: 'ruble', zlotys: 'zloty', kroner: 'krone', yen: 'yen', dollars: 'dollar' };
export const amount = (n: number, money: Money): string => `${n.toLocaleString('en-US')} ${n === 1 ? ONE[money] : money}`;

/** Baht, euros, rubles, zlotys, kroner, yen, dollars: about what it costs where the language is spoken, in whole ones. */
type Prices = readonly [number, number, number, number, number, number, number];
const ORDER: readonly Money[] = ['baht', 'euros', 'rubles', 'zlotys', 'kroner', 'yen', 'dollars'];

/** What's on the counter once it's handed over, made of what was asked for. */
export type ServedId = 'bowl' | 'glass';
/** How it can be had: with it or without. */
export type Option = 'chili' | 'ice';
export type Per = 'kilo' | 'bunch' | 'piece';
/** What there is to ask about one, besides what it costs and what it's called (stallLines.ts). */
export type Ask = 'inside' | 'colors' | 'bigger' | 'lower' | 'tryOn' | 'sizes' | 'sweet' | 'ripe' | 'sour';

export interface Ware {
  /** What it is when it's pointed at, without its article: "pork", "red shirt". */
  english: string;
  /** Named in the plural: "The shoes are 300 baht." */
  many?: true;
  /** What it is once it's bought, where that's more than the thing itself: "pork noodles". */
  sold?: string;
  /** The word asked for by "What's this called?", where that isn't `english`: "shirt" for a red one, "lime" for limes. */
  word?: string;
  /** About what it costs; left out for what comes with something else. */
  prices?: Prices;
  /** Sold by the kilo, the bunch or the piece, so how many is asked. Anything else is one. */
  per?: Per;
  /** There to be asked about and not to have by itself. */
  kept?: true;
  /** Asked about before it's handed over. */
  option?: Option;
  /** Handed over the wrong way round the first time, with the option or without. */
  slips?: true;
  serves?: ServedId;
  /** The seller goes this far down when asked. */
  haggles?: true;
  /** What the seller knows of it, for whatever else is asked. */
  facts: readonly string[];
  asks: readonly Ask[];
  /** What it is in the other pictures (things.ts), so a word asked for here comes back there. */
  thing?: ThingId;
  /** Where its base's middle stands in the picture, and its drawing's scale, width and height. */
  x: number;
  y: number;
  scale: number;
  size: readonly [number, number];
}

const NOODLES = {
  pork: { english: 'pork', sold: 'pork noodles', prices: [50, 8, 350, 25, 95, 800, 11], option: 'chili', slips: true, serves: 'bowl', facts: [], asks: [], x: 44, y: 164, scale: .78, size: [88, 38] },
  shrimp: { english: 'shrimp', sold: 'shrimp noodles', prices: [60, 9, 400, 30, 110, 900, 13], option: 'chili', slips: true, serves: 'bowl', facts: [], asks: [], thing: 'shrimp', x: 116, y: 162, scale: .74, size: [88, 62] },
  chili: { english: 'chili', facts: ['It comes with the noodles for nothing, for whoever wants it'], asks: [], x: 40, y: 207, scale: .74, size: [88, 46] },
  lime: { english: 'lime', facts: ['It comes with the noodles for nothing: customers help themselves'], asks: [], thing: 'lime', x: 98, y: 208, scale: .62, size: [88, 50] },
  broth: { english: 'broth', kept: true, facts: ['It goes in all the noodles', 'It is made with pork bones and daikon', 'It is not sold by itself'], asks: ['inside'], x: 290, y: 142, scale: .92, size: [88, 68] },
  water: { english: 'water', prices: [10, 2, 60, 5, 25, 120, 2], option: 'ice', serves: 'glass', facts: ['It is a small bottle, poured into a glass'], asks: [], x: 312, y: 206, scale: .72, size: [28, 80] },
} as const satisfies Record<string, Ware>;

const SIZES = 'It comes in small, medium and large, and the bigger ones are in the back';
const TRY = 'It can be tried on';
const CLOTHES = {
  redShirt: { english: 'red shirt', word: 'shirt', prices: [150, 12, 900, 50, 150, 1500, 15], haggles: true, facts: [SIZES, TRY], asks: ['colors', 'bigger', 'lower'], thing: 'shirt', x: 46, y: 122, scale: .95, size: [70, 76] },
  blueShirt: { english: 'blue shirt', word: 'shirt', prices: [150, 12, 900, 50, 150, 1500, 15], haggles: true, facts: [SIZES, TRY], asks: ['colors', 'bigger', 'lower'], thing: 'shirt', x: 118, y: 122, scale: .95, size: [70, 76] },
  greenShirt: { english: 'green shirt', word: 'shirt', prices: [200, 18, 1200, 60, 200, 1800, 20], haggles: true, facts: [SIZES, TRY], asks: ['colors', 'bigger', 'lower'], thing: 'shirt', x: 294, y: 122, scale: .95, size: [70, 76] },
  hat: { english: 'hat', prices: [100, 10, 700, 40, 120, 1200, 12], haggles: true, facts: ['There is one size', TRY], asks: ['tryOn', 'lower'], thing: 'hat', x: 58, y: 198, scale: .9, size: [78, 42] },
  shoes: { english: 'shoes', many: true, prices: [300, 25, 2500, 120, 400, 3500, 35], haggles: true, facts: ['They can be tried on'], asks: ['sizes', 'tryOn', 'lower'], thing: 'shoes', x: 172, y: 204, scale: .95, size: [66, 38] },
  bag: { english: 'paper bag', word: 'bag', prices: [5, 1, 20, 1, 5, 20, 1], facts: ['It is for carrying what they buy'], asks: [], thing: 'bag', x: 284, y: 206, scale: .9, size: [54, 64] },
} as const satisfies Record<string, Ware>;

const FRUIT = {
  mangoes: { english: 'mangoes', many: true, word: 'mango', prices: [60, 4, 300, 16, 50, 900, 6], per: 'kilo', facts: ['They are very sweet and ripe today', 'There is a piece to taste'], asks: ['sweet'], thing: 'mango', x: 58, y: 178, scale: 1, size: [96, 56] },
  bananas: { english: 'bananas', many: true, word: 'banana', prices: [40, 2, 150, 8, 30, 300, 2], per: 'bunch', facts: ['They are ripe, to eat today'], asks: ['ripe'], thing: 'banana', x: 170, y: 206, scale: 1, size: [96, 52] },
  limes: { english: 'limes', many: true, word: 'lime', prices: [5, 1, 40, 2, 8, 100, 1], per: 'piece', facts: ['They are very sour and full of juice'], asks: ['sour'], thing: 'lime', x: 284, y: 178, scale: 1, size: [96, 52] },
} as const satisfies Record<string, Ware>;

export type WareId = keyof typeof NOODLES | keyof typeof CLOTHES | keyof typeof FRUIT;

export interface Stall {
  /** Its name on the screen. */
  title: string;
  /** What it is, after "the seller at". */
  place: string;
  wares: readonly WareId[];
  /** What the seller says first. */
  first: string;
  /** What the seller asks for, one after another. */
  courses: readonly string[];
  /** What holds here and at no other stall. */
  rules: readonly string[];
  /** Its awning's colors, and where the seller stands. */
  awning: readonly [string, string];
  seller: number;
}

const ALL: Record<WareId, Ware> = { ...NOODLES, ...CLOTHES, ...FRUIT };
export const WARES: Readonly<Record<WareId, Ware>> = ALL;
export const WARE_IDS = Object.keys(ALL) as WareId[];
/** What a line can be said about: a thing in a picture, or one thing somebody in it has on, something at a stall, or something to eat or drink at the bar. */
export type Point = ThingId | WornId | StallPoint | FoodId | Glass;

/** What there is to point at on a stall: what it sells, and what's been handed over. */
export type StallPoint = WareId | ServedId;
export const isServed = (v: unknown): v is ServedId => v === 'bowl' || v === 'glass';
export const isWare = (v: unknown): v is WareId => typeof v === 'string' && Object.hasOwn(ALL, v);

const CREAM = '#fdf0cf';
export const STALLS: Record<StallId, Stall> = {
  noodles: {
    title: 'Street food',
    place: 'a street food stall that sells noodles',
    wares: Object.keys(NOODLES) as WareId[],
    first: 'a word of greeting and a question asking what they would like',
    courses: ['which noodles they would like', 'what they would like to drink'],
    rules: ['There is only enough left for one bowl of noodles, and one bottle of water.', 'Say a price only when they ask for it, or when they pay.', 'Once they have what they asked for, ask nothing more: they say when they want to pay.'],
    awning: ['#dd4b3e', CREAM],
    seller: 190,
  },
  clothes: {
    title: 'Clothes stall',
    place: 'a stall that sells clothes',
    wares: Object.keys(CLOTHES) as WareId[],
    first: 'a word of greeting, and that they are welcome to have a look first',
    courses: [],
    rules: ['There is one of each thing in their size.', 'Say what a thing costs as they take it, then ask whether they would like anything else.'],
    awning: ['#3a62b8', CREAM],
    seller: 206,
  },
  fruit: {
    title: 'Fruit stall',
    place: 'a stall that sells fruit',
    wares: Object.keys(FRUIT) as WareId[],
    first: 'a word of greeting, and that the mangoes are very sweet today',
    courses: [],
    rules: ['Once they have said how much of a thing they want, say what that costs, then ask whether they would like anything else.', 'Half a kilo is fine.'],
    awning: ['#4fa35a', CREAM],
    seller: 170,
  },
};

/** The most of a thing sold by the kilo, the bunch or the piece. */
export const MOST = 10;

/** How far a price is moved from the usual one, so asking what something costs tells the learner something. One by the kilo stays even, so half of it is a whole price too. */
const step = (p: number, per: Per | undefined) => (per === 'kilo' ? (p < 10 ? 2 : p < 50 ? 4 : p < 100 ? 10 : 50) : p < 10 ? 1 : p < 50 ? 5 : p < 100 ? 10 : p < 1000 ? 50 : 100);
const usual = (id: WareId, money: Money): number | undefined => WARES[id].prices?.[ORDER.indexOf(money)];

export type PriceList = Partial<Record<WareId, number>>;

/** What everything on a stall costs this time. Things that usually cost the same still do. */
export function pricesFor(stall: StallId, money: Money, random: () => number = Math.random): PriceList {
  const moved = new Map<number, number>();
  return Object.fromEntries(STALLS[stall].wares.flatMap((id) => {
    const p = usual(id, money);
    if (p === undefined) return [];
    if (!moved.has(p)) moved.set(p, Math.max(1, p + (Math.floor(random() * 3) - 1) * step(p, WARES[id].per)));
    return [[id, moved.get(p)!]];
  }));
}

/** What the seller comes down to when asked for less; undefined for what has one price. */
export function lowest(id: WareId, price: number): number | undefined {
  if (!WARES[id].haggles) return undefined;
  const off = price >= 1000 ? 200 : price >= 100 ? 20 : price >= 30 ? 5 : price >= 10 ? 2 : 1;
  return price - off;
}

/** The sizes shoes come in where that's the money. */
const shoeSizes = (money: Money): string => (money === 'dollars' ? '8 to 11' : money === 'yen' ? '25 to 28, in centimeters' : '40 to 43');

/** What the seller knows of a thing. */
export const factsOf = (id: WareId, money: Money): string[] => [...WARES[id].facts, ...(id === 'shoes' ? [`They come in sizes ${shoeSizes(money)}`] : [])];
