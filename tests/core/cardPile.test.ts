import { describe, expect, it } from 'vitest';
import { pileLayers } from '../../src/core/cardPile';

describe('the cards under a deck\'s pile', () => {
  it('grow with how many wait, up to four', () => {
    expect([1, 9, 10, 19, 20, 39, 40, 900].map(pileLayers)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it('are none when nothing waits', () => {
    expect(pileLayers(0)).toBe(0);
  });
});
