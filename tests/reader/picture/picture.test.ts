import { describe, expect, it } from 'vitest';
import type { SituationFeedback, SituationTurn } from '../../../src/reader/api';
import { compare, drawingOf, drawnBy, factOf, howItWent, makePicture, pictureAgain, pictureAnswer, pictureSent, readChanges, readTold, rightThisTime, TO_SAY, toSay, withChanges, worthAnother, type Change, type ToldPicture, type Placed } from '../../../src/reader/picture/picture';
import { canBe, THINGS, THING_IDS, type ThingId } from '../../../src/reader/picture/things';
import type { ChatLine } from '../../../src/reader/situations';
import { randomFrom } from '../../support/randomFrom';

const ALL = new Set<ThingId>(THING_IDS);
const CAT: Placed = { thing: 'cat', place: 'under', of: 'table', state: 'sleeping' };
const ROOM: Placed[] = [{ thing: 'table' }, CAT, { thing: 'man', state: 'sad' }, { thing: 'door', state: 'open' }, { thing: 'shoes', place: 'on', of: 'table', color: 'red' }];
const theirs = (draw?: Change[]): ChatLine => ({ speaker: 'them', turn: { line: 'x', english: '', words: [], unknown: [], done: false, audio: null, ...(draw ? { draw } : {}) } satisfies SituationTurn });
const mine: ChatLine = { speaker: 'you', text: 'y' };

describe('making a picture', () => {
  it('always has as many things to say, each once, where it can be', () => {
    const random = randomFrom(7);
    for (let i = 0; i < 400; i++) {
      const picture = makePicture(new Set(THING_IDS.filter(() => random() < .5)), random);
      expect(toSay(picture)).toHaveLength(TO_SAY);
      expect(new Set(picture.map((p) => p.thing)).size).toBe(picture.length);
      for (const p of picture) {
        if (p.place) {
          expect(canBe(p.thing, p.place, p.of!)).toBe(true);
          expect(picture.some((x) => x.thing === p.of)).toBe(true);
        }
        expect(!!p.state).toBe(!!THINGS[p.thing].states);
        // White is what's drawn when no color was said, so a white one couldn't be told from that.
        expect(!!p.color && p.color !== 'white').toBe(!!THINGS[p.thing].colored);
      }
    }
  });

  it('leans on the words the learner knows', () => {
    const random = randomFrom(3);
    const known = new Set<ThingId>(['table', 'cat', 'dog', 'book', 'hat', 'door', 'window', 'man', 'woman', 'shoes', 'bag']);
    const share = (k: ReadonlySet<ThingId>) => {
      const all = Array.from({ length: 200 }, () => makePicture(k, random)).flat();
      return all.filter((p) => known.has(p.thing)).length / all.length;
    };
    expect(share(known)).toBeGreaterThan(share(new Set()) + .2);
  });

  it('keeps a running animal on the open floor, and a sitting one out from under a bed', () => {
    const random = randomFrom(11);
    for (const p of Array.from({ length: 400 }, () => makePicture(ALL, random)).flat()) {
      if (p.state === 'running') expect(p.place).toBeUndefined();
      if (p.state === 'sitting') expect(p.of === 'bed' && p.place === 'under').toBe(false);
    }
  });
});

describe('saying what is in it', () => {
  it('leaves out a table that is said by saying what is on it', () => {
    expect(toSay(ROOM).map((p) => p.thing)).toEqual(['cat', 'man', 'door', 'shoes']);
    expect(toSay([{ thing: 'table' }])).toHaveLength(1);
  });

  it('says each as a sentence', () => {
    expect(factOf(CAT)).toBe('The cat is sleeping under the table.');
    expect(factOf({ thing: 'shoes', color: 'red', place: 'on', of: 'table' })).toBe('The red shoes are on the table.');
    expect(factOf({ thing: 'umbrella' })).toBe("There's an umbrella.");
    expect(factOf({ thing: 'flowers' })).toBe('There are flowers.');
    expect(factOf({ thing: 'man', state: 'sad' })).toBe('The man is sad.');
  });
});

describe("the friend's drawing", () => {
  it('is what their lines have added so far, so going back a line takes it back too', () => {
    const lines = [theirs(), mine, theirs([{ thing: 'table' }, CAT]), mine, theirs([{ thing: 'cat', state: 'sitting' }])];
    expect(drawingOf({ lines })).toEqual([{ thing: 'table' }, { ...CAT, state: 'sitting' }]);
    expect(drawingOf({ lines: lines.slice(0, 3) })).toEqual([{ thing: 'table' }, CAT]);
    expect(drawnBy({ lines })).toEqual(['cat']);
    expect(drawnBy({ lines: lines.slice(0, 4) })).toEqual([]);
  });

  it('moves a thing, takes it off what it was on, and rubs it out', () => {
    const drawing: Placed[] = [{ thing: 'table' }, CAT];
    expect(withChanges(drawing, [{ thing: 'cat', place: 'on', of: 'table' }])[1]).toEqual({ ...CAT, place: 'on' });
    expect(withChanges(drawing, [{ thing: 'cat', place: 'floor' }])[1]).toEqual({ thing: 'cat', state: 'sleeping' });
    expect(withChanges(drawing, [{ thing: 'cat', gone: true }])).toEqual([{ thing: 'table' }]);
    // What was under the table is still there without it.
    expect(withChanges(drawing, [{ thing: 'table', gone: true }])).toEqual([{ thing: 'cat', state: 'sleeping' }]);
  });
});

describe('comparing the two', () => {
  it('is all the same when it is', () => {
    expect(compare(ROOM, ROOM)).toEqual({ same: 4, of: 4, off: [] });
    // A closed door, a cat sitting and white shoes are how each is drawn when nobody has said.
    expect(compare([{ thing: 'door', state: 'closed' }], [{ thing: 'door' }]).off).toEqual([]);
  });

  it('says what would have put each right', () => {
    const drawing: Placed[] = [{ thing: 'table' }, { ...CAT, place: 'on' }, { thing: 'man' }, { thing: 'shoes', place: 'on', of: 'table', color: 'blue' }];
    expect(compare(ROOM, drawing)).toEqual({
      same: 0, of: 4, off: [
        { thing: 'cat', what: 'where', said: 'The cat is sleeping under the table.' },
        // Drawn with no look at all, since the learner never said how he looks.
        { thing: 'man', what: 'looks', said: 'The man is sad.' },
        { thing: 'door', what: 'missing', said: 'The door is open.' },
        { thing: 'shoes', what: 'looks', said: 'The red shoes are on the table.' },
      ],
    });
  });

  it('says what the drawing has that the picture has not', () => {
    expect(compare([{ thing: 'cat', state: 'sitting' }], [{ thing: 'cat' }, { thing: 'dog' }]).off).toEqual([{ thing: 'dog', what: 'extra', said: "There isn't a dog." }]);
    expect(compare([], [{ thing: 'flowers' }]).off[0]!.said).toBe("There aren't any flowers.");
  });

  it("doesn't count a table twice when it's only there for a thing put on it by mistake", () => {
    const off = compare([{ thing: 'cat', state: 'sitting' }], [{ thing: 'bed' }, { thing: 'cat', place: 'on', of: 'bed' }]).off;
    expect(off.map((o) => o.thing)).toEqual(['cat']);
  });
});

describe('telling the same one again', () => {
  const verdicts = (...all: ('right' | 'almost')[]): Pick<SituationFeedback, 'lines'> => ({ lines: all.map((verdict, index) => ({ index, verdict, corrected: '', note: '' })) });
  // The cat is on the table and the man was never said, then both are right and the shoes are gone.
  const first = { lines: [theirs([{ thing: 'table' }, { ...CAT, place: 'on' }, { thing: 'door', state: 'open' }, { thing: 'shoes', place: 'on', of: 'table', color: 'red' }])] };
  const second = { lines: [theirs([{ thing: 'table' }, CAT, { thing: 'door', state: 'open' }, { thing: 'man', state: 'sad' }])] };

  it('has the same things, and how it went the time before', () => {
    const again = pictureAgain(first, { things: ROOM }, verdicts('right', 'almost'));
    expect(again).toEqual({ things: ROOM, last: { same: 2, of: 4, right: 1, lines: 2, off: ['cat', 'man'] } });
    expect(pictureSent(again, []).again).toBe(true);
    // A third time is about the second.
    expect(pictureAgain(second, again, verdicts('right')).last).toEqual({ same: 3, of: 4, right: 1, lines: 1, off: ['shoes'] });
  });

  it('says what is right now and was wrong before', () => {
    const again = pictureAgain(first, { things: ROOM }, verdicts('right'));
    expect(rightThisTime(again, compare(ROOM, drawingOf(second)).off).map((p) => p.thing)).toEqual(['cat', 'man']);
    expect(rightThisTime(again, compare(ROOM, drawingOf(first)).off)).toEqual([]);
    expect(rightThisTime({ things: ROOM }, [])).toEqual([]);
  });

  it('is offered for a line to put right too, not only for the drawing', () => {
    const drawn = { lines: [theirs(ROOM)] };
    expect(worthAnother(howItWent(drawn, { things: ROOM }, verdicts('right', 'almost')))).toBe(true);
    expect(worthAnother(howItWent(first, { things: ROOM }, verdicts('right')))).toBe(true);
    expect(worthAnother(howItWent(drawn, { things: ROOM }, verdicts('right')))).toBe(false);
  });

  it('is kept with the picture, and only when it can be read', () => {
    const again: ToldPicture = pictureAgain(first, { things: ROOM }, verdicts('right'));
    expect(readTold(JSON.parse(JSON.stringify(again)))).toEqual(again);
    expect(readTold({ things: ROOM, last: { ...again.last, off: ['cat', 'lamp'] } })?.last?.off).toEqual(['cat']);
    expect(readTold({ things: ROOM, last: { same: 'x', of: 4, right: 1, lines: 1, off: [] } })).toEqual({ things: ROOM });
  });
});

describe('what the server is sent', () => {
  it('is how much there is and what is drawn on each turn, and what it shows only at the end', () => {
    const drawing: Placed[] = [{ thing: 'table' }, CAT];
    expect(pictureSent({ things: ROOM }, drawing)).toEqual({
      things: 4,
      again: false,
      drawing: [{ thing: 'table', place: '', of: '', state: '', color: '' }, { thing: 'cat', place: 'under', of: 'table', state: 'sleeping', color: '' }],
      unplaced: [],
      colored: ['door', 'shoes', 'shirt'],
    });
    expect(pictureAnswer({ things: ROOM }, drawing)).toEqual({
      shows: ['The cat is sleeping under the table.', 'The man is sad.', 'The door is open.', 'The red shoes are on the table.'],
      off: ['The man is sad.', 'The door is open.', 'The red shoes are on the table.'],
    });
  });
});

describe('what the friend may ask the place of', () => {
  const dog: Placed = { thing: 'dog', state: 'sleeping' };
  const sent = (drawing: Placed[]) => pictureSent({ things: [...ROOM, dog] }, drawing).unplaced;

  it('is only what is on, under or in something and is drawn by itself', () => {
    expect(sent([dog, { thing: 'man' }, { thing: 'table' }])).toEqual([]);
    expect(sent([dog, { thing: 'cat' }, { thing: 'shoes' }])).toEqual(['cat', 'shoes']);
  });

  it('is nothing once it has been put somewhere, right or not, and nothing that is not in the picture', () => {
    expect(sent([{ thing: 'table' }, CAT, { thing: 'shoes', place: 'under', of: 'table' }, { thing: 'hat' }])).toEqual([]);
  });
});

describe('reading one back', () => {
  it('gives back a picture as it was saved, and nothing for one it has no drawing for', () => {
    expect(readTold(JSON.parse(JSON.stringify({ things: ROOM })))).toEqual({ things: ROOM });
    expect(readTold({ things: [{ thing: 'lamp' }] })).toBeUndefined();
    expect(readTold({ things: [] })).toBeUndefined();
    expect(readTold(null)).toBeUndefined();
    expect(readTold({})).toBeUndefined();
  });

  it('keeps only what this app can draw of a change', () => {
    expect(readChanges([{ thing: 'lamp' }, { thing: 'cat', state: 'flying', color: 'red', place: 'on', of: 'dog' }, null, { thing: 'cat', gone: true }])).toEqual([{ thing: 'cat' }, { thing: 'cat', gone: true }]);
    expect(readChanges([{ thing: 'cat', place: 'floor' }])).toEqual([{ thing: 'cat', place: 'floor' }]);
    expect(readChanges(undefined)).toEqual([]);
  });
});
