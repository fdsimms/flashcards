// What there is to eat and drink at the bar (docs/read-and-listen/architecture.md, Situations, "Meeting someone"): what each
// is called, which card's word it shows, what it costs and who can't have it. The menu is made of these (menu.ts) and they're
// drawn in foodParts.ts. Pure data, tested.
import type DRAWINGS from './barDrawings.json';
import type { DrinkId } from './drinks';
import type { SnackId } from './snacks';
import type { Money } from './stalls';
import type { LikeId } from './strangers';

/** How a menu lists them, in this order. */
export const KINDS = ['dish', 'small', 'fruit', 'sweet', 'drink'] as const;
export type FoodKind = (typeof KINDS)[number];
type Tier = 'main' | 'plate' | 'snack' | 'sweet' | 'soft' | 'glass';

interface Food {
  /** What it is, without an article: "grilled fish". */
  english: string;
  /** One as it's ordered, when that isn't "the" and its name: "a beer". */
  one: string;
  /** More than one of a drink: "2 beers". Anything else is ordered by the plate. */
  more?: string;
  kind: FoodKind;
  tier: Tier;
  /** What a card for it may mean. */
  names: readonly string[];
  /** The card's drawing it's drawn with: for water the glass, since the drawing for the word is a drop. Left out for what has one of its own. */
  drawing?: keyof typeof DRAWINGS;
  /** One off the bar's own (snacks.ts, drinks.ts). */
  own?: SnackId | DrinkId;
  /** What somebody loves or can't stand (strangers.ts) that it is. */
  is?: LikeId;
  /** And what of that may be in it, so it's never on the menu for somebody who can't stand that. */
  has?: readonly LikeId[];
}

const FOOD_LIST = {
  chicken: { english: 'roast chicken', one: 'a roast chicken', kind: 'dish', tier: 'main', names: ['chicken', 'roast chicken'], drawing: 'roast-chicken', has: ['garlic'] },
  fish: { english: 'grilled fish', one: 'a grilled fish', kind: 'dish', tier: 'main', names: ['fish', 'grilled fish'], is: 'fish' },
  shrimp: { english: 'shrimp', one: 'some shrimp', kind: 'dish', tier: 'main', names: ['shrimp', 'prawn', 'shrimps', 'prawns'], drawing: 'shrimp', is: 'shrimp' },
  pork: { english: 'grilled pork skewers', one: 'some grilled pork skewers', kind: 'dish', tier: 'plate', names: ['pork', 'meat', 'grilled pork'], own: 'skewers', has: ['garlic'] },
  noodles: { english: 'noodle soup', one: 'a bowl of noodle soup', kind: 'dish', tier: 'plate', names: ['noodle soup', 'noodles', 'noodle'], drawing: 'noodle-soup', is: 'noodles', has: ['onions', 'garlic'] },
  soup: { english: 'soup', one: 'a bowl of soup', kind: 'dish', tier: 'plate', names: ['soup'], drawing: 'soup', has: ['onions', 'garlic', 'mushrooms'] },
  pasta: { english: 'pasta', one: 'a plate of pasta', kind: 'dish', tier: 'plate', names: ['pasta', 'spaghetti'], drawing: 'pasta', has: ['onions', 'garlic'] },
  pierogi: { english: 'pierogi', one: 'some pierogi', kind: 'dish', tier: 'plate', names: ['pierogi', 'dumpling', 'dumplings'], drawing: 'pierogi', has: ['onions', 'milk', 'mushrooms'] },
  sandwich: { english: 'sandwich', one: 'a sandwich', kind: 'dish', tier: 'plate', names: ['sandwich'], drawing: 'sandwich', has: ['onions', 'milk'] },
  tofu: { english: 'tofu', one: 'some tofu', kind: 'dish', tier: 'plate', names: ['tofu'], drawing: 'tofu', has: ['onions'] },
  salad: { english: 'salad', one: 'a salad', kind: 'dish', tier: 'plate', names: ['salad'], drawing: 'salad', has: ['onions'] },
  egg: { english: 'eggs', one: 'some eggs', kind: 'small', tier: 'snack', names: ['egg', 'eggs'], drawing: 'egg' },
  rice: { english: 'rice', one: 'a bowl of rice', kind: 'small', tier: 'snack', names: ['rice', 'steamed rice', 'cooked rice'], drawing: 'rice' },
  bread: { english: 'bread', one: 'some bread', kind: 'small', tier: 'snack', names: ['bread'], drawing: 'bread' },
  cheese: { english: 'cheese', one: 'some cheese', kind: 'small', tier: 'snack', names: ['cheese'], drawing: 'cheese', has: ['milk'] },
  corn: { english: 'corn', one: 'some corn', kind: 'small', tier: 'snack', names: ['corn'], drawing: 'corn' },
  vegetables: { english: 'vegetables', one: 'some vegetables', kind: 'small', tier: 'snack', names: ['vegetables', 'vegetable'], drawing: 'vegetables', has: ['onions', 'mushrooms'] },
  fries: { english: 'French fries', one: 'some French fries', kind: 'small', tier: 'snack', names: ['potato', 'potatoes', 'fries', 'french fries'], own: 'fries' },
  fruit: { english: 'fruit', one: 'some fruit', kind: 'fruit', tier: 'plate', names: ['fruit', 'fruits'], drawing: 'fruit' },
  apple: { english: 'apple', one: 'an apple', kind: 'fruit', tier: 'snack', names: ['apple'], drawing: 'apple' },
  banana: { english: 'bananas', one: 'some bananas', kind: 'fruit', tier: 'snack', names: ['banana', 'bananas'], drawing: 'banana' },
  grapes: { english: 'grapes', one: 'some grapes', kind: 'fruit', tier: 'snack', names: ['grape', 'grapes'], drawing: 'grape' },
  mango: { english: 'mango', one: 'a mango', kind: 'fruit', tier: 'snack', names: ['mango'], drawing: 'mango', is: 'mangoes' },
  orange: { english: 'orange', one: 'an orange', kind: 'fruit', tier: 'snack', names: ['orange'], drawing: 'orange' },
  papaya: { english: 'papaya', one: 'a papaya', kind: 'fruit', tier: 'snack', names: ['papaya'], drawing: 'papaya' },
  pineapple: { english: 'pineapple', one: 'a pineapple', kind: 'fruit', tier: 'snack', names: ['pineapple'], drawing: 'pineapple' },
  watermelon: { english: 'watermelon', one: 'some watermelon', kind: 'fruit', tier: 'snack', names: ['watermelon'], drawing: 'watermelon' },
  durian: { english: 'durian', one: 'a durian', kind: 'fruit', tier: 'plate', names: ['durian'], drawing: 'durian' },
  cake: { english: 'cake', one: 'a piece of cake', kind: 'sweet', tier: 'sweet', names: ['cake', 'piece of cake'], drawing: 'cake', is: 'cake', has: ['milk'] },
  iceCream: { english: 'ice cream', one: 'an ice cream', kind: 'sweet', tier: 'sweet', names: ['ice cream'], drawing: 'ice-cream', is: 'iceCream', has: ['milk'] },
  chocolate: { english: 'chocolate', one: 'some chocolate', kind: 'sweet', tier: 'sweet', names: ['chocolate'], drawing: 'chocolate', is: 'chocolate', has: ['milk'] },
  candy: { english: 'candy', one: 'some candy', kind: 'sweet', tier: 'snack', names: ['candy', 'sweets', 'sweet'], drawing: 'candy' },
  peanuts: { english: 'peanuts', one: 'some peanuts', kind: 'small', tier: 'snack', names: ['peanut', 'peanuts', 'nut', 'nuts'], own: 'peanuts' },
  wings: { english: 'chicken wings', one: 'some chicken wings', kind: 'small', tier: 'plate', names: ['chicken wing', 'chicken wings'], own: 'wings', has: ['spicy', 'garlic'] },
  chips: { english: 'chips with guacamole', one: 'some chips with guacamole', kind: 'small', tier: 'snack', names: ['tortilla chips', 'guacamole'], own: 'chips', has: ['onions', 'spicy', 'garlic'] },
  edamame: { english: 'edamame', one: 'some edamame', kind: 'small', tier: 'snack', names: ['edamame', 'soybeans'], own: 'edamame' },
  olives: { english: 'olives', one: 'some olives', kind: 'small', tier: 'snack', names: ['olive', 'olives'], own: 'olives' },
  rolls: { english: 'spring rolls', one: 'some spring rolls', kind: 'small', tier: 'plate', names: ['spring roll', 'spring rolls'], own: 'rolls', has: ['garlic', 'onions', 'mushrooms', 'shrimp'] },
  popcorn: { english: 'popcorn', one: 'some popcorn', kind: 'small', tier: 'snack', names: ['popcorn'], own: 'popcorn' },
  pizza: { english: 'pizza', one: 'a pizza', kind: 'dish', tier: 'plate', names: ['pizza'], own: 'pizza', has: ['milk', 'garlic', 'onions', 'mushrooms'] },
  beer: { english: 'beer', one: 'a beer', more: 'beers', kind: 'drink', tier: 'glass', names: ['beer'], own: 'beer' },
  wine: { english: 'red wine', one: 'a glass of red wine', more: 'glasses of red wine', kind: 'drink', tier: 'glass', names: ['wine', 'red wine'], own: 'wine' },
  cola: { english: 'cola', one: 'a cola', more: 'colas', kind: 'drink', tier: 'soft', names: ['cola', 'coke'], own: 'cola' },
  soda: { english: 'orange soda', one: 'an orange soda', more: 'orange sodas', kind: 'drink', tier: 'soft', names: ['soda', 'orange soda', 'soft drink'], own: 'orange' },
  limeSoda: { english: 'lime soda', one: 'a lime soda', more: 'lime sodas', kind: 'drink', tier: 'soft', names: ['lime soda'], own: 'lime' },
  water: { english: 'water', one: 'a glass of water', more: 'glasses of water', kind: 'drink', tier: 'soft', names: ['water'], drawing: 'glass' },
  juice: { english: 'juice', one: 'a juice', more: 'juices', kind: 'drink', tier: 'soft', names: ['juice', 'orange juice', 'fruit juice'], drawing: 'juice' },
  tea: { english: 'tea', one: 'a tea', more: 'teas', kind: 'drink', tier: 'soft', names: ['tea'], drawing: 'tea', is: 'tea' },
  coffee: { english: 'coffee', one: 'a coffee', more: 'coffees', kind: 'drink', tier: 'soft', names: ['coffee'], drawing: 'coffee', is: 'coffee' },
  milk: { english: 'milk', one: 'a glass of milk', more: 'glasses of milk', kind: 'drink', tier: 'soft', names: ['milk'], drawing: 'milk', is: 'milk' },
} as const satisfies Record<string, Food>;
export type FoodId = keyof typeof FOOD_LIST;
export const FOODS: Record<FoodId, Food> = FOOD_LIST;
export const FOOD_IDS = Object.keys(FOOD_LIST) as FoodId[];
export const isFood = (v: unknown): v is FoodId => typeof v === 'string' && Object.hasOwn(FOODS, v);
export const isDrink = (id: FoodId): boolean => FOODS[id].kind === 'drink';
/** So many of one, as it's ordered: "a beer", "2 beers", "2 orders of fruit". */
export const countOf = (id: FoodId, count: number): string => { const { english, one, more } = FOODS[id]; return count === 1 ? one : more ? `${count} ${more}` : `${count} orders of ${english}`; };

/** About what each costs, in whole ones, where the money is used. */
const PRICES: Record<Tier, Record<Money, number>> = {
  main: { baht: 180, euros: 15, rubles: 750, zlotys: 45, kroner: 215, yen: 1300, dollars: 18 },
  plate: { baht: 120, euros: 11, rubles: 550, zlotys: 34, kroner: 165, yen: 900, dollars: 14 },
  snack: { baht: 60, euros: 5, rubles: 250, zlotys: 18, kroner: 75, yen: 450, dollars: 7 },
  sweet: { baht: 90, euros: 7, rubles: 350, zlotys: 22, kroner: 95, yen: 600, dollars: 9 },
  soft: { baht: 45, euros: 3, rubles: 180, zlotys: 12, kroner: 45, yen: 350, dollars: 4 },
  glass: { baht: 120, euros: 6, rubles: 350, zlotys: 16, kroner: 95, yen: 600, dollars: 8 },
};
/** That for one of them, for what's served but isn't on the menu. */
export const usualPrice = (id: FoodId, money: Money): number => PRICES[FOODS[id].tier][money];
/** How far a price is moved from that, so the menu has to be read and the bill listened to. */
const step = (p: number): number => (p < 20 ? 1 : p < 100 ? 5 : p < 1000 ? 10 : 50);
export function priceOf(id: FoodId, money: Money, random: () => number): number {
  const p = usualPrice(id, money);
  return p + (Math.floor(random() * 5) - 2) * step(p);
}

/** "a fish, two beers and a cake", out of any words. */
export const listed = (xs: readonly string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
