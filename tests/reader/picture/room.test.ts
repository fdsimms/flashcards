import { describe, expect, it } from 'vitest';
import { HEIGHT, layOut, WIDTH } from '../../../src/reader/picture/layout';
import { PARTS } from '../../../src/reader/picture/parts';
import { makePicture, type Placed } from '../../../src/reader/picture/picture';
import { alone, backdrop, layersOf, outlineOn, paintedOn, ringsOn, thingsIn } from '../../../src/reader/picture/room';
import { COLORS, GARMENTS, SCENES, THINGS, THING_IDS, WEARERS, type Color, type PartId, type ThingId, type Wear } from '../../../src/reader/picture/things';
import { drawingProblems } from '../../support/drawingProblems';
import { randomFrom } from '../../support/randomFrom';

const BOWL: Placed[] = [{ thing: 'table' }, { thing: 'bowl', place: 'on', of: 'table' }, { thing: 'egg', place: 'in', of: 'bowl' }, { thing: 'cat', place: 'on', of: 'table' }];

describe('drawing a picture', () => {
  it('has a drawing for every thing, in each look and color it can have', () => {
    for (const id of Object.keys(PARTS) as PartId[]) {
      const thing = id in THINGS ? THINGS[id as ThingId] : undefined;
      const drawings = [undefined, ...(thing?.states ?? [])].flatMap((state) => (thing?.usual ? COLORS : [undefined]).map((color) => PARTS[id]({ state, color })));
      for (const d of drawings) expect(drawingProblems(d)).toEqual([]);
      if (thing?.states || thing?.usual) expect(new Set(drawings).size).toBeGreaterThan(1);
    }
    // A basket and a box are drawn in two halves, so what's in one is between them, and the room itself is painted (`backdrop`).
    expect(THING_IDS.filter((id) => !(id in PARTS))).toEqual(['basket', 'box', 'wall', 'floor', 'sky', ...SCENES]);
  });

  it('can be drawn in any color, each its own', () => {
    for (const id of Object.keys(PARTS) as PartId[]) {
      const thing = id in THINGS ? THINGS[id as ThingId] : undefined;
      // Nobody is a color: only what they have on is.
      if (thing && !thing.usual) continue;
      for (const state of [undefined, ...(thing?.states ?? [])]) {
        const drawings = COLORS.map((color) => PARTS[id]({ state, color }));
        for (const d of drawings) expect(drawingProblems(d)).toEqual([]);
        expect(new Set(drawings).size, `${id} ${state}`).toBe(COLORS.length);
      }
    }
  });

  it('is drawable whatever is in it, day and night', () => {
    const random = randomFrom(9);
    for (let i = 0; i < 100; i++) expect(drawingProblems(thingsIn(layOut(makePicture(new Set(), random)), i % 2 === 0))).toEqual([]);
    for (const mine of [true, false]) for (const night of [true, false]) expect(drawingProblems(backdrop([], mine, night))).toEqual([]);
    expect(backdrop([], true, true)).not.toBe(backdrop([], true, false));
  });

  it('paints the wall and the floor in any color, and leaves the friend paper until they are told', () => {
    const room = (color: Color): Placed[] => [{ thing: 'wall', color }, { thing: 'floor', color }];
    for (const night of [false, true]) {
      expect(new Set(COLORS.map((c) => backdrop(room(c), true, night))).size).toBe(COLORS.length);
      for (const c of COLORS) for (const p of paintedOn(room(c), night)) expect(drawingProblems(p.svg)).toEqual([]);
    }
    expect(backdrop(room('pink'), false, false)).toBe(backdrop([], false, false));
    expect(paintedOn([{ thing: 'floor', color: 'pink' }, { thing: 'cat' }], false).map((p) => p.id)).toEqual(['floor']);
    // One with nothing to say of it is white, and one from before walls had a color looks as it did.
    expect(backdrop([{ thing: 'wall' }, { thing: 'floor' }], true, false)).toBe(backdrop(room('white'), true, false));
    expect(backdrop([{ thing: 'cat' }], true, false)).toBe(backdrop([], true, false));
    for (const thing of ['wall', 'floor'] as const) expect(drawingProblems(alone({ thing, color: 'green' }, false))).toEqual([]);
  });

  it('dresses somebody, with what nobody has said only penciled in', () => {
    for (const who of WEARERS) {
      const of = (wear?: Wear) => PARTS[who]({ state: 'smiling', wear });
      const looks = [of(), of({}), ...GARMENTS.flatMap((g) => [of({ [g]: '' }), ...COLORS.map((c) => of({ [g]: c }))])];
      for (const d of looks) expect(drawingProblems(d)).toEqual([]);
      expect(new Set(looks).size).toBe(looks.length);
    }
    const spots = layOut([{ thing: 'woman', wear: { dress: 'red', shoes: 'blue' } }]);
    expect(outlineOn(spots, 'woman.dress')).not.toBe('');
    expect(outlineOn(spots, 'woman.hat')).toBe('');
    expect(alone(spots[0]!, false, [], 'shoes')).not.toBe(alone(spots[0]!, false));
  });

  it("draws a bowl's near side over what is in it, and nothing else", () => {
    const drawn = thingsIn(layOut(BOWL), false);
    const at = (part: PartId, state?: string) => drawn.indexOf(PARTS[part]({ state }));
    expect(at('bowl')).toBeLessThan(at('egg'));
    expect(at('egg')).toBeLessThan(at('bowlFront'));
    expect(at('bowlFront')).toBeLessThan(at('cat'));
  });

  it('puts what was just drawn on a layer of its own, with the bowl it went in', () => {
    const spots = layOut(BOWL);
    expect(layersOf(spots, new Set(), false)).toHaveLength(1);
    const egg = layersOf(spots, new Set<ThingId>(['egg']), false);
    expect(egg.map((l) => l.fresh)).toEqual([false, true, false]);
    expect(egg[1]!.svg).toContain(PARTS.bowlFront({}));
    for (const l of egg) expect(drawingProblems(l.svg)).toEqual([]);
  });

  it('rings what is different, whole inside the picture', () => {
    const rings = ringsOn(layOut([{ thing: 'man' }, { thing: 'dog' }]), new Set<ThingId>(['man', 'cat']));
    expect(rings.match(/<ellipse/g)).toHaveLength(1);
    const [cy, ry] = [/cy="([\d.]+)"/, /ry="([\d.]+)"/].map((r) => Number(rings.match(r)![1]));
    expect(cy! + ry!).toBeLessThan(214);
  });
});

describe('one thing picked out of a picture', () => {
  it('is drawn by itself, looking as it does there, with nothing of where it was', () => {
    for (const thing of THING_IDS) for (const night of [true, false]) expect(drawingProblems(alone({ thing }, night))).toEqual([]);
    const cat = alone({ thing: 'cat', place: 'under', of: 'table', state: 'sleeping' }, false);
    expect(cat).toBe(alone({ thing: 'cat', state: 'sleeping' }, false));
    expect(cat).not.toBe(alone({ thing: 'cat', state: 'sitting' }, false));
    expect(cat).toContain(PARTS.cat({ state: 'sleeping' }));
  });

  it('has an outline around it, whole inside the picture, and none for one that is not there', () => {
    const spots = layOut(BOWL);
    expect(outlineOn(spots, 'dog')).toBe('');
    for (const { thing } of BOWL) {
      const [, x, y, w, h] = /x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(outlineOn(spots, thing))!.map(Number);
      expect(drawingProblems(outlineOn(spots, thing))).toEqual([]);
      expect(Math.min(x!, y!)).toBeGreaterThan(3);
      expect(x! + w!).toBeLessThan(WIDTH - 3);
      expect(y! + h!).toBeLessThan(HEIGHT - 3);
    }
  });
});

describe('a color somebody said', () => {
  const drawn = (p: Placed) => alone(p, false);
  it('is painted, unless it is the one the thing has anyway', () => {
    expect(drawn({ thing: 'cat', color: 'green' })).not.toBe(drawn({ thing: 'cat' }));
    expect(drawn({ thing: 'banana', color: 'yellow' })).toBe(drawn({ thing: 'banana' }));
  });

  it('is white for a door until one is, which a blue one would be taken for', () => {
    expect(drawn({ thing: 'door', color: 'blue' })).not.toBe(drawn({ thing: 'door' }));
    expect(drawn({ thing: 'door', color: 'white' })).toBe(drawn({ thing: 'door' }));
  });
});
