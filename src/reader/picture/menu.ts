// The menu at the bar (docs/read-and-listen/architecture.md, Situations, "Meeting someone"): eight things each time, mostly ones
// whose word is in the learner's deck, with their prices and no words on it. Pure, so it's tested.
import { FOOD_IDS, FOODS, isDrink, isFood, KINDS, priceOf, type FoodId, type FoodKind } from './foods';
import type { Money } from './stalls';
import type { LikeId } from './strangers';

export interface MenuItem { id: FoodId; price: number }

/** What the words in the learner's deck mean (tools/pictureWords.ts): the ones they know, and the ones there that they don't yet. */
export interface DeckWords { known: ReadonlySet<string>; learning: ReadonlySet<string> }
export const NO_WORDS: DeckWords = { known: new Set(), learning: new Set() };

/** How many of each are on it: as many as fit in two rows of pictures. */
const DISHES = 6, DRINKS = 2;
/** Of those dishes, how many are new words: one still to learn in the deck, or one it hasn't got, to ask the name of (the owner's choice, 2 January 2027, over leaving those out). */
const NEW = 1;
/** The most of a kind before the others run out, so it isn't all fruit for somebody who has just learned those. */
const MOST: Partial<Record<FoodKind, number>> = { small: 3, fruit: 2, sweet: 2 };
/** How often it has what they can't stand, and how often what they love: often enough to find out by offering it, and to order from memory. */
const THEIRS = 0.7;
/** How often the waiter brings the wrong dish. */
const WRONG = 0.5;

/** In an order of their own each time. */
function shuffled<T>(of: readonly T[], random: () => number): T[] {
  return of.map((x) => [random(), x] as const).sort(([a], [b]) => a - b).map(([, x]) => x);
}

/** `loves` and `hates`: the stranger's. What may have something they can't stand in it, like onions in a soup, is left off, since nothing in a picture would say so. */
export function makeMenu({ known, learning }: DeckWords, { loves, hates }: { loves: LikeId; hates: LikeId }, money: Money, random: () => number): MenuItem[] {
  const all = shuffled(FOOD_IDS, random).filter((id) => !FOODS[id].has?.includes(hates) && FOODS[id].is !== hates);
  const has = (id: FoodId, words: ReadonlySet<string>) => FOODS[id].names.some((n) => words.has(n));
  const theirs = [hates, loves].flatMap((like) => { const id = FOOD_IDS.find((f) => FOODS[f].is === like); return id && !FOODS[id].has?.includes(hates) && random() < THEIRS ? [id] : []; });
  const pick = (drink: boolean, of: number, fresh: number): FoodId[] => {
    const out = theirs.filter((id) => isDrink(id) === drink).slice(0, of);
    const add = (from: readonly FoodId[], upTo: number, capped: boolean) => {
      for (const id of from) {
        const { kind } = FOODS[id];
        if (out.length < upTo && !out.includes(id) && (!capped || out.filter((o) => FOODS[o].kind === kind).length < (MOST[kind] ?? of))) out.push(id);
      }
    };
    const mine = all.filter((id) => isDrink(id) === drink);
    const studied = mine.filter((id) => has(id, known)), waiting = mine.filter((id) => !has(id, known) && has(id, learning));
    // Somebody who knows only a few words for food gets the bar's own first.
    const unseen = studied.length >= of ? mine.filter((id) => !has(id, known) && !has(id, learning)).slice(0, fresh) : [];
    const news = waiting.length ? waiting : unseen;
    add(studied, news.length ? of - fresh : of, true);
    add(news, of, true);
    add(studied, of, true);
    // The bar's own snacks and glasses, and then anything at all.
    add(mine.filter((id) => FOODS[id].own), of, true);
    add(mine, of, true);
    add(mine, of, false);
    return out;
  };
  const items = [...pick(false, DISHES, NEW), ...pick(true, DRINKS, 0)];
  return items.sort((a, b) => KINDS.indexOf(FOODS[a].kind) - KINDS.indexOf(FOODS[b].kind)).map((id) => ({ id, price: priceOf(id, money, random) }));
}

/** What the waiter brings in place of the first dish ordered, about half the time. Never what they can't stand, which has a story of its own. */
export function wrongDish(menu: readonly MenuItem[], hates: LikeId, random: () => number): FoodId | undefined {
  const dishes = menu.filter(({ id }) => !isDrink(id) && FOODS[id].is !== hates);
  return random() < WRONG ? dishes[Math.floor(random() * dishes.length)]?.id : undefined;
}

/** A saved one; undefined when there was none, or it has something this app doesn't. */
export function readMenu(v: unknown): MenuItem[] | undefined {
  if (!Array.isArray(v) || !v.length) return undefined;
  const items = (v as unknown[]).flatMap((x) => { const i = x as Partial<MenuItem> | null; return i && isFood(i.id) && Number.isInteger(i.price) && i.price! > 0 ? [{ id: i.id, price: i.price! }] : []; });
  return items.length === v.length ? items : undefined;
}
