import { describe, expect, it } from 'vitest';
import { boxOf, HEIGHT, layOut, WIDTH } from '../../../src/reader/picture/layout';
import { makePicture, type Placed } from '../../../src/reader/picture/picture';
import { THING_IDS } from '../../../src/reader/picture/things';
import { randomFrom } from '../../support/randomFrom';

const ROOM: Placed[] = [{ thing: 'table' }, { thing: 'cat', place: 'under', of: 'table', state: 'sleeping' }, { thing: 'plate', place: 'on', of: 'table' }, { thing: 'shrimp', place: 'on', of: 'plate' }, { thing: 'dog', state: 'running' }];
const where = (things: Placed[], thing: string, like = layOut([])) => layOut(things, like).find((s) => s.thing === thing)!;

describe('where the things in a picture go', () => {
  it('puts every one of them in the picture, whole', () => {
    const random = randomFrom(5);
    for (let i = 0; i < 400; i++) {
      const things = makePicture(new Set(THING_IDS), random);
      const spots = layOut(things);
      expect(spots.map((s) => s.thing).sort()).toEqual(things.map((p) => p.thing).sort());
      for (const b of spots.map(boxOf)) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width).toBeLessThanOrEqual(WIDTH);
        expect(b.y + b.height).toBeLessThanOrEqual(HEIGHT);
      }
    }
  });

  it('draws what is under a thing behind it, and what is on it in front', () => {
    expect(layOut(ROOM).map((s) => s.thing)).toEqual(['cat', 'table', 'plate', 'shrimp', 'dog']);
  });

  it('stands a thing on what it is on', () => {
    const table = boxOf(where(ROOM, 'table')), plate = where(ROOM, 'plate'), cat = where(ROOM, 'cat');
    expect(plate.y).toBeLessThan(table.y + 20);
    expect(cat.y).toBeGreaterThan(plate.y);
    expect(plate.x).toBeGreaterThan(table.x);
    expect(plate.x).toBeLessThan(table.x + table.width);
  });

  it("puts a thing in the friend's drawing where it is in the picture, whatever else is there", () => {
    const picture = layOut(ROOM);
    expect(where([{ thing: 'dog' }], 'dog', picture).x).toBe(where(ROOM, 'dog').x);
    expect(where([{ thing: 'bed' }, { thing: 'dog' }, { thing: 'table' }], 'table', picture).x).toBe(where(ROOM, 'table').x);
  });

  it('leaves the rest where it is as more is drawn', () => {
    const picture = layOut(ROOM);
    const before = where([{ thing: 'table' }], 'table', picture);
    const after = where([{ thing: 'table' }, { thing: 'cat', place: 'on', of: 'table' }, { thing: 'dog' }], 'table', picture);
    expect([after.x, after.y]).toEqual([before.x, before.y]);
  });
});
