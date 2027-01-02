import { describe, expect, it } from 'vitest';
import { BAR_HEIGHT, BAR_WIDTH, barBehind, barBubbles, barSvg, barTable, BUBBLE_BOX, BUBBLE_ROOM, BUBBLES, drawingAlone, layoutOf, placeSizes, spotBox, spotRing, wordSize } from '../../../src/reader/picture/bar';
import { fitBar } from '../../../src/reader/picture/fit';
import { BAR_SAMPLE } from '../../../src/reader/picture/samples';
import { barOf, factDrawing } from '../../../src/reader/picture/strangers';

const SAMPLE = { ...BAR_SAMPLE, language: 'th' as const };

describe('the bar', () => {
  it('keeps every bubble and plate in the picture, and no two bubbles on top of each other', () => {
    for (const friend of [false, true]) {
      const { bubbles, scale, plates } = layoutOf(friend), w = BUBBLE_BOX.width * scale, h = BUBBLE_BOX.height * scale;
      const at = BUBBLES.map((id) => bubbles[id]);
      for (const [x, y] of at) expect(x - w / 2 >= 0 && x + w / 2 <= BAR_WIDTH && y - h / 2 >= 0 && y + h / 2 <= BAR_HEIGHT).toBe(true);
      at.forEach(([x, y], i) => at.slice(i + 1).forEach(([a, b]) => expect(Math.abs(x - a) >= w || Math.abs(y - b) >= h).toBe(true)));
      expect(plates).toHaveLength(friend ? 2 : 1);
    }
  });

  it('draws somebody else once the friend has come over, and only the bubbles asked for', () => {
    const alone = barBehind(barOf(SAMPLE, {}), 'talking'), both = barBehind(barOf(SAMPLE, {}), 'talking', 'listening');
    expect(both.length).toBeGreaterThan(alone.length);
    expect(barSvg(alone)).toContain(`viewBox="0 0 ${BAR_WIDTH} ${BAR_HEIGHT}"`);
    const full = { loves: { picture: factDrawing(SAMPLE, 'loves')! } };
    expect(barBubbles(false, full, undefined, ['from']).length).toBeLessThan(barBubbles(false, full, undefined).length);
    expect(barBubbles(false, full, 'work')).not.toBe(barBubbles(false, full, undefined));
  });

  it('draws what’s on the table over it, and by itself what has just been put down', () => {
    const before = barOf({ ...SAMPLE, snacks: ['peanuts'] }, {}), now = barOf({ ...SAMPLE, snacks: [] }, { left: 'fish', right: 'menu', learner: 'tea' });
    for (const friend of [false, true]) {
      const all = barTable(now, friend), fish = barTable(now, friend, (spot) => spot === 'left');
      expect(fish.length).toBeGreaterThan(100);
      expect(all).toContain(fish);
      expect(barTable(now, friend, (spot) => spot !== 'left') + fish).toHaveLength(all.length);
      // A bowl from before there was a menu, on the side the menu is now.
      expect(barTable(before, friend, (spot) => spot === 'right')).not.toBe('');
      expect(barTable(before, friend, (spot) => spot === 'left' || spot === 'friend')).toBe('');
      for (const spot of ['left', 'right', 'stranger', 'learner', ...(friend ? ['friend' as const] : [])] as const) {
        const { x, y, width, height } = spotBox(spot, friend)!;
        expect(spotRing(spot, friend)).toContain('<ellipse');
        expect(x - width / 2 >= 0 && x + width / 2 <= BAR_WIDTH && y + height / 2 <= BAR_HEIGHT, `${spot} ${friend}`).toBe(true);
      }
    }
  });

  it('has nowhere to tap for a friend who hasn’t come, and no two glasses that share a tap', () => {
    expect([spotBox('friend', false), spotRing('friend', false)]).toEqual([undefined, '']);
    const [stranger, learner, friend] = (['stranger', 'learner', 'friend'] as const).map((spot) => spotBox(spot, true)!);
    expect(stranger!.x + stranger!.width / 2).toBeLessThanOrEqual(learner!.x - learner!.width / 2);
    expect(learner!.x + learner!.width / 2).toBeLessThanOrEqual(friend!.x - friend!.width / 2);
  });

  it('has every drawing as shapes, for a tile too', () => {
    expect(drawingAlone(factDrawing(SAMPLE, 'work')!)).toContain('<path');
  });

  it('makes words as big as asked, or as small as they have to be', () => {
    expect(wordSize(['From'], BUBBLE_ROOM, 1, 15)).toBe(15);
    expect(wordSize(['Chiang', 'Mai'], BUBBLE_ROOM, 1, 40)).toBeLessThan(20);
    expect(wordSize(['Nizhny', 'Novgorod'], BUBBLE_ROOM, 1, 40)).toBeLessThan(wordSize(['Oslo'], BUBBLE_ROOM, 1, 40));
  });

  it('has a place as it’s said there, with how the app writes it under it where that can be read', () => {
    const hatYai = { word: 'หาดใหญ่', english: 'Hat Yai' }, both = placeSizes(hatYai, BUBBLE_ROOM, 1.25, 16);
    expect(both.word).toBeGreaterThan(14);
    expect(both.english).toBeGreaterThanOrEqual(9);
    expect(both.word * 1.5 + both.english * 1.16).toBeLessThanOrEqual(BUBBLE_ROOM.height * 1.25 + 0.01);
    expect(placeSizes(hatYai, BUBBLE_ROOM, 0.95, 16)).toMatchObject({ english: 0 });
    expect(placeSizes(hatYai, BUBBLE_ROOM, 0.95, 16).word).toBeGreaterThan(14);
    expect(placeSizes({ word: 'Kraków' }, BUBBLE_ROOM, 1.25, 16)).toEqual({ word: 16, english: 0 });
  });

  it('is as wide as a phone, and narrower with what’s under it beside it where there’s no height for it', () => {
    expect(fitBar({ width: 390, height: 844, keyboard: 0 })).toEqual({ beside: false, wide: 390 });
    expect(fitBar({ width: 375, height: 812, keyboard: 0 }).beside).toBe(false);
    expect(fitBar({ width: 375, height: 667, keyboard: 0 })).toEqual({ beside: true, wide: 261 });
    expect(fitBar({ width: 390, height: 844, keyboard: 336 })).toEqual({ beside: true, wide: 276 });
    expect(fitBar({ width: 1024, height: 768, keyboard: 0 }).beside).toBe(true);
  });
});
