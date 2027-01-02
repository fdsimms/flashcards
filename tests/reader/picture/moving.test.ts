import { describe, expect, it } from 'vitest';
import type { SituationFeedback, SituationTurn } from '../../../src/reader/api';
import { couldSay, fullFor, howMoved, makeRoom, movingAnswer, movingSent, PLACE_WORDS, readMoving, roomNow, stillToCarry, TO_CARRY, wordsUsed, type MovingDay } from '../../../src/reader/picture/moving';
import type { Change, Placed } from '../../../src/reader/picture/picture';
import { canBe, THING_IDS, type ThingId } from '../../../src/reader/picture/things';
import type { ChatLine } from '../../../src/reader/situations';
import { randomFrom } from '../../support/randomFrom';

const DAY: MovingDay = {
  game: 'move',
  things: [{ thing: 'bed' }, { thing: 'table' }, { thing: 'window' }, { thing: 'basket' }],
  carried: [{ thing: 'shoes', color: 'red' }, { thing: 'hat' }, { thing: 'pillow' }, { thing: 'flowers' }],
  cat: 1,
};
const theirs = (...draw: Change[]): ChatLine => ({ speaker: 'them', turn: { line: 'x', english: '', words: [], unknown: [], done: false, audio: null, draw } satisfies SituationTurn });
const mine: ChatLine = { speaker: 'you', text: 'y' };
const after = (...lines: Change[][]) => ({ lines: [theirs(), ...lines.flatMap((draw) => [mine, theirs(...draw)])] });
const SHOES: Change = { thing: 'shoes', place: 'under', of: 'bed' };
const CAT: Change = { thing: 'cat', place: 'on', of: 'bed', state: 'sleeping' };

describe('making a room', () => {
  it('has somewhere for every place word, whatever is carried, and four things to put there', () => {
    const random = randomFrom(5);
    for (let i = 0; i < 300; i++) {
      const day = makeRoom(new Set(THING_IDS.filter(() => random() < .4)), new Set(), random);
      expect(new Set(day.carried.map((c) => c.thing)).size).toBe(TO_CARRY);
      for (const word of PLACE_WORDS) for (const c of day.carried) expect(day.things.some((h) => canBe(c.thing, word, h.thing))).toBe(true);
      // Never for the first to go in, so there's one that just goes where it's told, and never only for the last.
      expect(day.cat).toBeGreaterThan(0);
      expect(day.cat).toBeLessThan(TO_CARRY - 1);
    }
  });

  it('is mostly known words, with one to ask about, and has what was missed', () => {
    const known = new Set<ThingId>(['bed', 'table', 'shoes', 'hat', 'pillow', 'flowers', 'book']);
    const random = randomFrom(2);
    for (let i = 0; i < 50; i++) {
      const day = makeRoom(known, new Set(['gift']), random);
      expect(day.things.slice(0, 2).map((t) => t.thing).sort()).toEqual(['bed', 'table']);
      const carried = day.carried.map((c) => c.thing);
      expect(carried).toContain('gift');
      expect(carried.filter((id) => known.has(id))).toHaveLength(2);
    }
  });
});

describe('the room as things are carried in', () => {
  it('has each where it was put, looking as it did when it was carried', () => {
    const room = roomNow(after([SHOES]), DAY);
    expect(room).toEqual([...DAY.things, { thing: 'shoes', place: 'under', of: 'bed', color: 'red' }]);
    expect(stillToCarry(room, DAY).map((c) => c.thing)).toEqual(['hat', 'pillow', 'flowers']);
    // Moved again later, it keeps its color.
    expect(roomNow(after([SHOES], [{ thing: 'shoes', place: 'floor' }]), DAY).at(-1)).toEqual({ thing: 'shoes', color: 'red' });
  });

  it('counts a place word when the place was taken', () => {
    expect([...wordsUsed(after([SHOES], [CAT]))].sort()).toEqual(['on', 'under']);
    expect(wordsUsed(after([{ thing: 'shoes', place: 'floor' }])).size).toBe(0);
  });

  it('has no room beside a sleeping cat, for a second thing in the basket or on a chair, or for a fourth on a bed', () => {
    const room: Placed[] = [...DAY.things, { thing: 'chair' }, { thing: 'book', place: 'in', of: 'basket' }, { thing: 'hat', place: 'on', of: 'chair' }];
    expect(fullFor('shoes', room)).toEqual([{ place: 'in', of: 'basket' }, { place: 'on', of: 'chair' }]);
    expect(fullFor('shoes', [...DAY.things, { thing: 'cat', place: 'on', of: 'bed', state: 'sleeping' }])).toEqual([{ place: 'on', of: 'bed' }]);
    const three: Placed[] = (['hat', 'pillow', 'book'] as const).map((thing) => ({ thing, place: 'on', of: 'bed' }));
    expect(fullFor('shoes', [...DAY.things, ...three])).toEqual([{ place: 'on', of: 'bed' }]);
    // Moved within a place it's in already, it isn't in its own way.
    expect(fullFor('book', room)).toEqual([{ place: 'on', of: 'chair' }]);
  });
});

describe('what the server is sent', () => {
  it('is the room, everything still to go in, and the cat once something is in', () => {
    const first = movingSent(after(), DAY);
    expect(first).toMatchObject({ things: 4, full: [], cat: false });
    expect(first.carrying.map((c) => c.thing)).toEqual(['shoes', 'hat', 'pillow', 'flowers']);
    expect(first.carrying[0]!.color).toBe('red');
    expect(movingSent(after([SHOES]), DAY).cat).toBe(true);
    // Not met yet, it can still be met later; met, it's in the room and there's no other.
    expect(movingSent(after([SHOES], [{ thing: 'hat', place: 'floor' }]), DAY).cat).toBe(true);
    const met = movingSent(after([SHOES], [CAT]), DAY);
    expect(met.cat).toBe(false);
    expect(met.full).toEqual([{ place: 'on', of: 'bed' }]);
    expect(met.carrying.map((c) => c.thing)).toEqual(['hat', 'pillow', 'flowers']);
    // Any of them can go in next.
    expect(movingSent(after([{ thing: 'flowers', place: 'in', of: 'basket' }]), DAY)).toMatchObject({ carrying: [{ thing: 'shoes' }, { thing: 'hat' }, { thing: 'pillow' }], full: [{ place: 'in', of: 'basket' }] });
  });

  it('has where everything ended up with the feedback, and what the unused place words could have said', () => {
    const done = after([SHOES], [{ thing: 'hat', place: 'floor' }]);
    expect(movingAnswer(done, DAY)).toEqual({ shows: ['The red shoes are under the bed.', 'The hat is on the floor.'], off: ['Put the shoes on the bed.', 'Put the hat in the basket.'] });
    expect(couldSay(after([SHOES], [CAT], [{ thing: 'hat', place: 'in', of: 'basket' }]), DAY)).toEqual([]);
    const right = { lines: [{ verdict: 'right' }, { verdict: 'almost' }] } as unknown as SituationFeedback;
    expect(howMoved(done, right)).toEqual({ used: 1, of: 3, right: 1, lines: 2 });
  });
});

it('is read back as it was saved', () => {
  expect(readMoving(JSON.parse(JSON.stringify(DAY)))).toEqual(DAY);
  for (const bad of [null, {}, { ...DAY, carried: [] }, { ...DAY, things: [{ thing: 'unicorn' }] }, { ...DAY, cat: 'x' }]) expect(readMoving(bad)).toBeUndefined();
});
