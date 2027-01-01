import { describe, expect, it } from 'vitest';
import { sizeOf } from '../../../src/tools/pictureCard/cast';
import type { PictureQuestion, Standing } from '../../../src/tools/pictureCard/deal';
import { PAPER_EDGE } from '../../../src/core/noteIcon';
import { boxIn, ground, layersOf, markAt, nearestSpot, openIn, pictureFit, pieceOf, ringOn, SMALLEST, spotAt, spotMarks, tapsIn } from '../../../src/tools/pictureCard/draw';

const ROOM: Standing[] = [{ id: 'bed', x: 100 }, { id: 'basket', x: 260 }, { id: 'dog', x: 300 }, { id: 'cat', relation: 'on', of: 'bed' }];

describe('where things are', () => {
  it('puts one thing on another', () => {
    expect(spotAt(ROOM, 'bed', 'on')).toEqual({ x: 100, y: 162 });
    const cat = boxIn(ROOM, 'cat');
    expect(cat.y + cat.height).toBe(162);
    expect(boxIn(ROOM, 'bed')).toEqual({ x: 22, y: 114, width: 156, height: 110 });
  });

  it('is found by a tap, with the small thing over the big one and room for a finger', () => {
    const taps = tapsIn([...ROOM, { id: 'shoes', relation: 'under', of: 'bed' }]), order = taps.map((t) => t.id);
    expect(order.indexOf('cat')).toBeGreaterThan(order.indexOf('bed'));
    expect(order.indexOf('shoes')).toBeGreaterThan(order.indexOf('bed'));
    for (const t of taps) { expect(t.box.width).toBeGreaterThanOrEqual(48); expect(t.box.height).toBeGreaterThanOrEqual(48); }
  });

  it('is open wherever nothing is yet', () => {
    const open = openIn(ROOM);
    expect(open.map((s) => `${s.relation} ${s.of}`)).toEqual(['under bed', 'in basket']);
    expect(nearestSpot(open, markAt(open[1]!))).toBe(1);
    expect(nearestSpot(open, { x: 110, y: 200 })).toBe(0);
    expect(nearestSpot(open, { x: 180, y: 40 })).toBe(-1);
  });
});

describe('the drawing', () => {
  it('is whole, in a room or outside, day and night', () => {
    for (const night of [false, true]) for (const stage of ['room', 'outside'] as const) expect(ground(stage, night)).toMatch(/^<svg viewBox="0 0 340 250".*<\/svg>$/);
    expect(ground('room', true)).not.toBe(ground('room', false));
    expect(pieceOf('cat', false)).toMatch(/^<svg viewBox="[\d.-]+ [\d.-]+ [\d.]+ [\d.]+"/);
    // On a dark card it has a pale edge, as a word's own picture does.
    expect(pieceOf('cat', true)).toContain(PAPER_EDGE);
    expect(pieceOf('cat', false)).not.toContain(PAPER_EDGE);
  });

  it('has what was just put in as a layer of its own, between what is behind it and in front', () => {
    expect(layersOf(ROOM, undefined, false).map((l) => l.fresh)).toEqual([false]);
    const put: Standing[] = [...ROOM, { id: 'hat', relation: 'in', of: 'basket' }];
    expect(layersOf(put, 'hat', false).map((l) => l.fresh)).toEqual([false, true, false]);
  });

  it('keeps a ring inside the picture', () => {
    const q = { ask: 'where', about: 'hat', standing: [{ id: 'fridge', x: 30 }, { id: 'hat', relation: 'on', of: 'fridge' }] } as unknown as PictureQuestion;
    for (const ask of ['where', 'name'] as const) {
      const [, cx, cy, rx, ry] = /<ellipse cx="([\d.]+)" cy="([\d.]+)" rx="([\d.]+)" ry="([\d.]+)"/.exec(ringOn({ ...q, ask }, false, false))!.map(Number);
      expect(cx! - rx!).toBeGreaterThan(2);
      expect(cy! - ry!).toBeGreaterThan(2);
    }
  });

  it('marks each open place', () => {
    expect(spotMarks(openIn(ROOM), true, 1).match(/<ellipse/g)).toHaveLength(2);
  });

  it('shows nearly all of something low in the basket, over its front', () => {
    const inside = (id: 'shoes' | 'cat') => boxIn([{ id: 'basket', x: 200 }, { id, relation: 'in', of: 'basket' }], id);
    const front = boxIn([{ id: 'basket', x: 200 }], 'basket').y + 76 - 30;
    expect(front - inside('shoes').y).toBeGreaterThan(sizeOf('shoes').height * .8);
    expect(front - inside('cat').y).toBeGreaterThanOrEqual(30);
  });

  it('makes a picture smaller only where the card has no room for it, down to half', () => {
    expect(pictureFit(650, 250, 230)).toEqual({ share: 1, tight: false });
    expect(pictureFit(450, 266, 230)).toEqual({ share: .8, tight: false });
    expect(pictureFit(300, 250, 230)).toEqual({ share: SMALLEST, tight: true });
  });
});
