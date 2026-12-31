import { describe, expect, it } from 'vitest';
import { HEIGHT, layOut, WIDTH } from '../../../src/reader/picture/layout';
import { PARTS } from '../../../src/reader/picture/parts';
import { makePicture, type Placed } from '../../../src/reader/picture/picture';
import { alone, backdrop, layersOf, outlineOn, ringsOn, thingsIn } from '../../../src/reader/picture/room';
import { COLORS, THINGS, THING_IDS, type PartId, type ThingId } from '../../../src/reader/picture/things';
import { randomFrom } from '../../support/randomFrom';

const TAGS = new Set(['svg', 'g', 'path', 'ellipse', 'circle', 'rect']);

/** The tags still open at the end, and any that react-native-svg isn't asked to draw: empty when it can be drawn. */
function problems(xml: string): string[] {
  const open: string[] = [], bad: string[] = [];
  for (const [, close, tag, self] of xml.matchAll(/<(\/?)([a-zA-Z]+)[^>]*?(\/?)>/g)) {
    if (!TAGS.has(tag!)) bad.push(tag!);
    if (close) { if (open.pop() !== tag) bad.push(`</${tag}>`); } else if (!self) open.push(tag!);
  }
  if (/NaN|undefined|\[object/.test(xml)) bad.push('a value that is not a number');
  return [...bad, ...open];
}

const BOWL: Placed[] = [{ thing: 'table' }, { thing: 'bowl', place: 'on', of: 'table' }, { thing: 'egg', place: 'in', of: 'bowl' }, { thing: 'cat', place: 'on', of: 'table' }];

describe('drawing a picture', () => {
  it('has a drawing for every thing, in each look and color it can have', () => {
    for (const id of Object.keys(PARTS) as PartId[]) {
      const thing = id in THINGS ? THINGS[id as ThingId] : undefined;
      const drawings = [undefined, ...(thing?.states ?? [])].flatMap((state) => (thing?.colored ? COLORS : [undefined]).map((color) => PARTS[id]({ state, color })));
      for (const d of drawings) expect(problems(d)).toEqual([]);
      if (thing?.states || thing?.colored) expect(new Set(drawings).size).toBeGreaterThan(1);
    }
    // A basket is drawn in two halves, so what's in it is between them.
    expect(THING_IDS.filter((id) => !(id in PARTS))).toEqual(['basket']);
  });

  it('is drawable whatever is in it, day and night', () => {
    const random = randomFrom(9);
    for (let i = 0; i < 100; i++) expect(problems(thingsIn(layOut(makePicture(new Set(), random)), i % 2 === 0))).toEqual([]);
    for (const mine of [true, false]) for (const night of [true, false]) expect(problems(backdrop(mine, night))).toEqual([]);
    expect(backdrop(true, true)).not.toBe(backdrop(true, false));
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
    for (const l of egg) expect(problems(l.svg)).toEqual([]);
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
    for (const thing of THING_IDS) for (const night of [true, false]) expect(problems(alone({ thing }, night))).toEqual([]);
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
      expect(problems(outlineOn(spots, thing))).toEqual([]);
      expect(Math.min(x!, y!)).toBeGreaterThan(3);
      expect(x! + w!).toBeLessThan(WIDTH - 3);
      expect(y! + h!).toBeLessThan(HEIGHT - 3);
    }
  });
});
