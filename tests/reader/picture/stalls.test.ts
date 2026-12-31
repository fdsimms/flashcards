import { describe, expect, it } from 'vitest';
import type { Language } from '../../../src/reader/api';
import { HEIGHT, WIDTH } from '../../../src/reader/picture/layout';
import { amount, factsOf, isStall, isWare, lowest, MONEY, pricesFor, STALL_IDS, STALLS, WARE_IDS, WARES, type Money } from '../../../src/reader/picture/stalls';
import { isThing } from '../../../src/reader/picture/things';
import { randomFrom } from '../../support/randomFrom';

const MONIES = [...new Set(Object.values(MONEY))] as Money[];

describe('the stalls', () => {
  it('have every thing on just one of them, with something to buy', () => {
    const all = STALL_IDS.flatMap((s) => STALLS[s].wares);
    expect([...all].sort()).toEqual([...WARE_IDS].sort());
    for (const s of STALL_IDS) expect(STALLS[s].wares.filter((w) => WARES[w].prices).length).toBeGreaterThanOrEqual(3);
  });

  it('have everything inside the picture', () => {
    for (const id of WARE_IDS) {
      const { x, y, scale, size: [w, h] } = WARES[id];
      expect(x - w * scale / 2).toBeGreaterThanOrEqual(0);
      expect(x + w * scale / 2).toBeLessThanOrEqual(WIDTH);
      expect(y - h * scale).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(HEIGHT);
    }
  });

  it('price everything in whole money, that can be halved by the kilo, and never for nothing', () => {
    const random = randomFrom(3);
    for (let i = 0; i < 40; i++) for (const s of STALL_IDS) for (const money of MONIES) {
      const prices = pricesFor(s, money, random);
      for (const id of STALLS[s].wares) {
        const p = prices[id];
        if (!WARES[id].prices) { expect(p).toBeUndefined(); continue; }
        expect(Number.isInteger(p) && p! > 0).toBe(true);
        if (WARES[id].per === 'kilo') expect(p! % 2).toBe(0);
        const low = lowest(id, p!);
        if (low !== undefined) expect(low > 0 && low < p!).toBe(true);
      }
    }
  });

  it('move the prices of things that cost the same together', () => {
    const random = randomFrom(5);
    for (let i = 0; i < 20; i++) {
      const p = pricesFor('clothes', 'baht', random);
      expect(p.redShirt).toBe(p.blueShirt);
    }
    expect(new Set(Array.from({ length: 20 }, () => pricesFor('noodles', 'baht', random).shrimp)).size).toBeGreaterThan(1);
  });

  it('are ones the app knows, by things it can draw elsewhere', () => {
    for (const id of WARE_IDS) { const { thing } = WARES[id]; if (thing) expect(isThing(thing)).toBe(true); }
    expect([isStall('fruit'), isStall('tell'), isWare('bowl'), isWare('toString')]).toEqual([true, false, false, false]);
  });

  it('say money and sizes as they are where the language is spoken', () => {
    expect([amount(1, 'euros'), amount(2, 'euros'), amount(1, 'baht')]).toEqual(['1 euro', '2 euros', '1 baht']);
    expect(factsOf('shoes', MONEY['ja' as Language]).join()).toContain('25 to 28');
    expect(factsOf('hat', 'baht').join()).not.toContain('sizes');
  });
});
