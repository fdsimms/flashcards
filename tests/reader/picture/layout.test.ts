import { describe, expect, it } from 'vitest';
import { arranged, boxOf, COVERED, crowding, HEIGHT, layOut, placesToTap, WIDTH } from '../../../src/reader/picture/layout';
import { makePicture, type Placed } from '../../../src/reader/picture/picture';
import { THING_IDS, type Wear } from '../../../src/reader/picture/things';
import { randomFrom } from '../../support/randomFrom';

const ROOM: Placed[] = [{ thing: 'table' }, { thing: 'cat', place: 'under', of: 'table', state: 'sleeping' }, { thing: 'plate', place: 'on', of: 'table' }, { thing: 'shrimp', place: 'on', of: 'plate' }, { thing: 'dog', state: 'running' }];
const arrangedPicture = (random: () => number): Placed[] => arranged(makePicture(new Set(THING_IDS), random), random) ?? arrangedPicture(random);
const where = (things: Placed[], thing: string, like = layOut([])) => layOut(things, like).find((s) => s.thing === thing)!;

describe('where the things in a picture go', () => {
  it('puts every one of them in the picture, whole', () => {
    const random = randomFrom(5);
    for (let i = 0; i < 400; i++) {
      const things = arrangedPicture(random);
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

describe('setting a picture out', () => {
  it('gives each thing by itself a place of its own, which it keeps in the picture and in the drawing', () => {
    const things = arranged(ROOM, randomFrom(1))!;
    expect(things.map((p) => p.at !== undefined)).toEqual(ROOM.map((p) => !p.place));
    const spots = layOut(things);
    for (const p of things) if (p.at !== undefined) expect(spots.find((s) => s.thing === p.thing)!.x).toBe(p.at);
    expect(where([{ thing: 'dog' }], 'dog', spots).x).toBe(things.find((p) => p.thing === 'dog')!.at);
    expect(crowding(spots)).toBeLessThanOrEqual(COVERED);
  });

  it('never has something on the floor look as if it is under furniture', () => {
    const at = (x: number) => crowding(layOut([{ thing: 'table', at: 200 }, { thing: 'shoes', at: x }]));
    expect(at(200)).toBe(1);
    expect(at(60)).toBe(0);
  });

  it('is not done with more than there is room for', () => {
    expect(arranged((['table', 'bed', 'fridge', 'fan', 'chair', 'man', 'woman'] as const).map((thing) => ({ thing })), randomFrom(1))).toBeNull();
  });
});

describe('where a finger picks a thing', () => {
  it('has part of every thing in reach, inside the picture', () => {
    const random = randomFrom(11);
    for (let i = 0; i < 300; i++) {
      const spots = layOut(arrangedPicture(random));
      const places = placesToTap(spots);
      const hit = new Map<string, number>();
      for (let x = 1; x < WIDTH; x += 2) for (let y = 1; y < HEIGHT; y += 2) {
        const at = places.filter(({ box: b }) => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height).pop();
        if (at) hit.set(at.id, (hit.get(at.id) ?? 0) + 4);
      }
      // What's left of each once the ones over it are taken off: enough to find with a finger.
      for (const s of spots) expect(hit.get(s.thing) ?? 0, `${s.thing} in ${spots.map((x) => x.thing).join(' ')}`).toBeGreaterThan(350);
      for (const { box: b } of places) {
        expect(Math.min(b.x, b.y)).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width).toBeLessThanOrEqual(WIDTH);
        expect(b.y + b.height).toBeLessThanOrEqual(HEIGHT);
      }
    }
  });

  it('has each thing somebody has on in reach, and still somebody to pick, with the wall and the floor behind', () => {
    const wear: Wear = { shirt: 'red', pants: 'blue', shoes: 'white', hat: 'yellow', glasses: 'black' };
    const spots = layOut([{ thing: 'wall', color: 'pink' }, { thing: 'floor', color: 'green' }, { thing: 'man', wear }]), places = placesToTap(spots);
    const hit = new Map<string, number>();
    for (let x = 0; x < WIDTH; x++) for (let y = 0; y < HEIGHT; y++) {
      const at = places.filter(({ box: b }) => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height).pop()!;
      hit.set(at.id, (hit.get(at.id) ?? 0) + 1);
    }
    expect([...hit.keys()].sort()).toEqual(['floor', 'man', 'man.glasses', 'man.hat', 'man.pants', 'man.shirt', 'man.shoes', 'wall']);
    for (const [id, area] of hit) expect(area, id).toBeGreaterThan(400);
    expect(places.slice(0, 2).map((p) => p.id).sort()).toEqual(['floor', 'wall']);
  });

  it('puts the small thing over the big one it is on', () => {
    const order = placesToTap(layOut(ROOM)).map((p) => p.id);
    expect(order[0]).toBe('table');
    expect(order.indexOf('shrimp')).toBeGreaterThan(order.indexOf('plate'));
  });
});
