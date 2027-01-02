import { describe, expect, it } from 'vitest';
import { countOf, FOOD_IDS, FOODS, isDrink, KINDS, priceOf } from '../../../src/reader/picture/foods';
import { makeMenu, NO_WORDS, readMenu, wrongDish, type DeckWords } from '../../../src/reader/picture/menu';
import { amount, MONEY } from '../../../src/reader/picture/stalls';
import type { LikeId } from '../../../src/reader/picture/strangers';

/** The same run of numbers each time. */
function numbers(seed: number): () => number {
  let n = seed;
  return () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
}
const menus = (words: DeckWords = NO_WORDS, loves: LikeId = 'singing', hates: LikeId = 'rain', of = 200) => { const random = numbers(11); return Array.from({ length: of }, () => makeMenu(words, { loves, hates }, 'baht', random)); };
const share = (of: ReturnType<typeof menus>, has: (ids: string[]) => boolean) => of.filter((m) => has(m.map((i) => i.id))).length / of.length;

describe('the menu', () => {
  it('has six dishes and two drinks, each once, by kind, with the drinks last', () => {
    for (const menu of menus()) {
      const ids = menu.map((i) => i.id), kinds = ids.map((id) => KINDS.indexOf(FOODS[id].kind));
      expect(new Set(ids).size).toBe(8);
      expect(ids.filter(isDrink)).toHaveLength(2);
      expect(kinds).toEqual([...kinds].sort((a, b) => a - b));
    }
  });

  it('is made from the words the learner knows, with one still to learn', () => {
    const known = ['fish', 'noodles', 'egg', 'rice', 'salad', 'pork', 'mango', 'tea', 'beer', 'water'], words = { known: new Set(known), learning: new Set(['cheese', 'bread']) };
    for (const menu of menus(words)) {
      const names = menu.map((i) => FOODS[i.id].names);
      expect(names.filter((n) => n.some((x) => words.learning.has(x)))).toHaveLength(1);
      expect(names.filter((n) => n.some((x) => words.known.has(x)))).toHaveLength(7);
    }
  });

  it('has one the deck hasn’t got when nothing is still to learn, and everybody knows enough for the rest', () => {
    const words = { known: new Set(['fish', 'noodles', 'egg', 'rice', 'salad', 'pork', 'mango', 'tea', 'beer', 'water']), learning: new Set<string>() };
    for (const menu of menus(words)) expect(menu.filter((i) => !isDrink(i.id) && !FOODS[i.id].names.some((x) => words.known.has(x)))).toHaveLength(1);
  });

  it('isn’t all fruit for somebody who knows only fruit, and is mostly the bar’s own for somebody with no words for food yet', () => {
    const fruit = { known: new Set(['apple', 'banana', 'mango', 'orange', 'papaya', 'watermelon', 'grape']), learning: new Set(['fish', 'soup', 'rice', 'bread']) };
    for (const menu of menus(fruit)) expect(menu.filter((i) => FOODS[i.id].kind === 'fruit')).toHaveLength(2);
    for (const menu of menus()) expect(menu.filter((i) => FOODS[i.id].own).length).toBeGreaterThanOrEqual(5);
  });

  it('often has what they love or can’t stand, and never what may have some of that in it', () => {
    const shrimp = menus(NO_WORDS, 'mangoes', 'shrimp');
    for (const id of ['shrimp', 'mango']) { const s = share(shrimp, (ids) => ids.includes(id)); expect(s > 0.55 && s < 0.85, `${id} ${s}`).toBe(true); }
    const all = { known: new Set(FOOD_IDS.flatMap((id) => FOODS[id].names)), learning: new Set<string>() };
    for (const menu of menus(all, 'cheese' as LikeId, 'onions')) for (const { id } of menu) expect(FOODS[id].has ?? []).not.toContain('onions');
  });

  it('has the wrong dish brought about half the time, never a drink or what they can’t stand', () => {
    const random = numbers(3), wrong = menus(NO_WORDS, 'mangoes', 'shrimp').map((menu) => ({ menu, id: wrongDish(menu, 'shrimp', random) }));
    const brought = wrong.flatMap(({ menu, id }) => (id ? [{ menu, id }] : []));
    expect(brought.length / wrong.length).toBeGreaterThan(0.35);
    expect(brought.length / wrong.length).toBeLessThan(0.65);
    for (const { menu, id } of brought) { expect(isDrink(id)).toBe(false); expect(id).not.toBe('shrimp'); expect(menu.map((i) => i.id)).toContain(id); }
  });

  it('costs about what it does where the language is spoken, in amounts people say', () => {
    const random = numbers(5);
    for (const money of new Set(Object.values(MONEY))) for (const id of FOOD_IDS) {
      const price = priceOf(id, money, random);
      expect(Number.isInteger(price) && price > 0, `${id} ${amount(price, money)}`).toBe(true);
      if (money === 'baht' || money === 'rubles') expect(price % 5).toBe(0);
    }
  });

  it('is ordered by the glass or by the plate', () => {
    expect([countOf('beer', 1), countOf('beer', 2), countOf('tea', 2), countOf('fish', 1), countOf('grapes', 2)]).toEqual(['a beer', '2 beers', '2 teas', 'a grilled fish', '2 orders of grapes']);
    for (const id of FOOD_IDS) expect(isDrink(id)).toBe(!!FOODS[id].more);
  });

  it('is read back whole or not at all', () => {
    const [menu] = menus();
    expect(readMenu(JSON.parse(JSON.stringify(menu)))).toEqual(menu);
    for (const wrong of [undefined, [], 'fish', [{ id: 'fish' }], [{ id: 'stew', price: 90 }], [{ id: 'fish', price: -1 }]]) expect(readMenu(wrong)).toBeUndefined();
  });
});
