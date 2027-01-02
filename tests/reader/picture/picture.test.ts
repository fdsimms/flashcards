import { describe, expect, it } from 'vitest';
import type { SituationFeedback, SituationTurn } from '../../../src/reader/api';
import { compare, drawingOf, drawnBy, factOf, factsOf, howItWent, makePicture, pictureAgain, pictureAnswer, parted, pictureSent, readChanges, readTold, rightThisTime, sameness, TO_COLOR, TO_SAY, toSay, withChanges, wordsIn, worthAnother, type Change, type ToldPicture, type Placed } from '../../../src/reader/picture/picture';
import { canBe, COLORS, isGround, isScene, THINGS, unusual, WEARERS, WORD_IDS, type KnownWord } from '../../../src/reader/picture/things';
import type { ChatLine } from '../../../src/reader/situations';
import { randomFrom } from '../../support/randomFrom';

const ALL = new Set<KnownWord>([...WORD_IDS, ...COLORS]);
const CAT: Placed = { thing: 'cat', place: 'under', of: 'table', state: 'sleeping' };
const ROOM: Placed[] = [{ thing: 'table' }, CAT, { thing: 'man', state: 'sad' }, { thing: 'door', state: 'open' }, { thing: 'shoes', place: 'on', of: 'table', color: 'red' }];
const theirs = (draw?: Change[]): ChatLine => ({ speaker: 'them', turn: { line: 'x', english: '', words: [], unknown: [], done: false, audio: null, ...(draw ? { draw } : {}) } satisfies SituationTurn });
const mine: ChatLine = { speaker: 'you', text: 'y' };

describe('making a picture', () => {
  it('always has as many things to say, each once, where it can be', () => {
    const random = randomFrom(7);
    for (let i = 0; i < 400; i++) {
      const picture = makePicture(new Set([...WORD_IDS, ...COLORS].filter(() => random() < .5)), random);
      const outside = picture.map((p) => p.thing).find(isScene);
      const say = toSay(picture).filter((p) => !isGround(p.thing)), dressed = picture.filter((p) => p.wear);
      // Somebody's clothes are one more thing to say.
      expect(say.length + dressed.length).toBeGreaterThanOrEqual(TO_SAY);
      expect(say.length + dressed.length).toBeLessThanOrEqual(TO_SAY + 1);
      expect(picture.filter((p) => isGround(p.thing)).map((p) => p.thing)).toEqual(outside ? ['sky', outside] : ['wall', 'floor']);
      // A cow isn't in a room, nor a bed in a street.
      if (!outside) expect(picture.filter((p) => THINGS[p.thing].outdoors)).toEqual([]);
      expect(new Set(picture.map((p) => p.thing)).size).toBe(picture.length);
      for (const p of picture) {
        if (p.place) {
          expect(canBe(p.thing, p.place, p.of!)).toBe(true);
          expect(picture.some((x) => x.thing === p.of)).toBe(true);
        }
        expect(!!p.state).toBe(!!THINGS[p.thing].states);
        // A color it has anyway couldn't be told from one nobody has given it.
        if (p.color && p.thing !== 'sky') expect(unusual(p.thing)).toContain(p.color);
      }
      expect(say.filter((p) => p.color)).toHaveLength(dressed.length ? TO_COLOR - 1 : TO_COLOR);
      for (const p of dressed) {
        const on = Object.values(p.wear!);
        expect(WEARERS).toContain(p.thing);
        expect(new Set(on).size).toBe(on.length);
        expect(on.every(Boolean)).toBe(true);
        // "The red shirt" would be either.
        expect(picture.some((x) => x.thing === 'shirt' || x.thing === 'hat' || x.thing === 'shoes' || x.thing === 'bag')).toBe(false);
      }
    }
  });

  it('is mostly words the learner knows, with one or two they do not, whatever those are', () => {
    const random = randomFrom(5), seen = new Set<KnownWord>();
    const often: KnownWord[] = ['table', 'bed', 'chair', 'cat', 'dog', 'book', 'hat', 'door', 'window', 'man', 'woman', 'shoes', 'bag', 'egg', 'shirt', 'pants', 'floor', 'red', 'blue', 'green', 'white', 'black'];
    // Then with a few more of them learned, as the deck grows.
    for (const known of [often, [...often, 'shorts', 'sky', 'street', 'farm', 'sun', 'cloud'] as KnownWord[]].map((ids) => new Set(ids))) {
      const counts = Array.from({ length: 4000 }, () => wordsIn(makePicture(known, random)).filter((w) => !known.has(w))).map((fresh) => { fresh.forEach((w) => seen.add(w)); return fresh.length; });
      expect(Math.max(...counts)).toBeLessThanOrEqual(2);
      expect(counts.filter((n) => n > 0).length / counts.length).toBeGreaterThan(.9);
    }
    // None is kept out.
    expect([...WORD_IDS, ...COLORS].filter((w) => !often.includes(w) && !seen.has(w))).toEqual([]);
  });

  it('is a whole picture with every word known, and with none', () => {
    const random = randomFrom(6);
    for (const known of [ALL, new Set<KnownWord>()]) for (let i = 0; i < 100; i++) expect(toSay(makePicture(known, random)).length).toBeGreaterThanOrEqual(TO_SAY - 1);
  });

  it('leans on the words the learner knows', () => {
    const random = randomFrom(3);
    const known = new Set<KnownWord>(['table', 'cat', 'dog', 'book', 'hat', 'door', 'window', 'man', 'woman', 'shoes', 'bag']);
    const share = (k: ReadonlySet<KnownWord>) => {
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
    expect(drawingOf({ lines }, {})).toEqual([{ thing: 'table' }, { ...CAT, state: 'sitting' }]);
    expect(drawingOf({ lines: lines.slice(0, 3) }, {})).toEqual([{ thing: 'table' }, CAT]);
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
    expect(again).toEqual({ things: ROOM, waits: true, last: { same: 2, of: 4, right: 1, lines: 2, off: ['cat', 'man'] } });
    expect(pictureSent(again, []).again).toBe(true);
    // A third time is about the second.
    expect(pictureAgain(second, again, verdicts('right')).last).toEqual({ same: 3, of: 4, right: 1, lines: 1, off: ['shoes'] });
  });

  it('says what is right now and was wrong before', () => {
    const again = pictureAgain(first, { things: ROOM }, verdicts('right'));
    expect(rightThisTime(again, compare(ROOM, drawingOf(second, {})).off).map((p) => p.thing)).toEqual(['cat', 'man']);
    expect(rightThisTime(again, compare(ROOM, drawingOf(first, {})).off)).toEqual([]);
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
    expect(readTold({ things: ROOM, last: { ...again.last, off: ['cat', 'unicorn'] } })?.last?.off).toEqual(['cat']);
    expect(readTold({ things: [{ thing: 'dog', at: 40 }], waits: true })).toEqual({ things: [{ thing: 'dog', at: 40 }], waits: true });
    expect(readTold({ things: ROOM, last: { same: 'x', of: 4, right: 1, lines: 1, off: [] } })).toEqual({ things: ROOM });
  });
});

describe('what the server is sent', () => {
  it('is how much there is and what is drawn on each turn, and what it shows only at the end', () => {
    const drawing: Placed[] = [{ thing: 'table' }, CAT];
    expect(pictureSent({ things: ROOM }, drawing)).toEqual({
      draws: 3,
      things: 4,
      again: false,
      drawing: [{ thing: 'table', place: '', of: '', state: '', color: '' }, { thing: 'cat', place: 'under', of: 'table', state: 'sleeping', color: '' }],
      told: 1,
      uncolored: [],
      undressed: [],
      unplaced: false,
      weather: false,
    });
    expect(pictureAnswer({ things: ROOM }, drawing)).toEqual({
      shows: ['The cat is sleeping under the table.', 'The man is sad.', 'The door is open.', 'The red shoes are on the table.'],
      off: ['The man is sad.', 'The door is open.', 'The red shoes are on the table.'],
    });
  });
});

describe('waiting for a place', () => {
  const dog: Change = { thing: 'dog', state: 'sleeping' };
  const drawn = (...draws: Change[][]) => drawingOf({ lines: draws.map((d) => theirs(d)) }, { waits: true });

  it('is for what is said with no place, until any place is', () => {
    expect(drawn([dog])).toEqual([{ ...dog, waiting: true }]);
    expect(drawn([dog], [{ thing: 'dog', color: 'green' }])).toEqual([{ ...dog, color: 'green', waiting: true }]);
    expect(drawn([dog], [{ thing: 'dog', place: 'floor' }])).toEqual([dog]);
    expect(drawn([{ thing: 'bed' }, dog], [{ thing: 'dog', place: 'on', of: 'bed' }])[1]).toEqual({ ...dog, place: 'on', of: 'bed' });
    expect(drawn([{ ...dog, place: 'floor' }])).toEqual([dog]);
  });

  it('is never for people, furniture or what is on the wall, or in a conversation from before it', () => {
    expect(drawn([{ thing: 'man' }, { thing: 'table' }, { thing: 'door' }, { thing: 'tv' }]).some((p) => p.waiting)).toBe(false);
    expect(drawingOf({ lines: [theirs([dog])] }, {})).toEqual([dog]);
  });

  it('keeps what is in a thing with it, and both fall in together', () => {
    const fruit: Change[] = [{ thing: 'basket' }, { thing: 'egg', place: 'in', of: 'basket' }, { thing: 'man' }];
    const { inside, waiting } = parted(drawn(fruit));
    expect(inside.map((p) => p.thing)).toEqual(['man']);
    expect(waiting.map((w) => [w.thing.thing, ...w.held.map((h) => h.thing)])).toEqual([['basket', 'egg']]);
    const put = { lines: [theirs(fruit), theirs([{ thing: 'basket', place: 'floor' }])] };
    expect(parted(drawingOf(put, { waits: true })).waiting).toEqual([]);
    expect(drawnBy(put, drawingOf(put, { waits: true }))).toEqual(['basket', 'egg']);
  });

  it("isn't right while it waits, and what would have put it right says where it is", () => {
    const things: Placed[] = [{ thing: 'dog', state: 'sleeping' }];
    expect(compare(things, drawn([dog])).off).toEqual([{ thing: 'dog', what: 'where', said: 'The dog is sleeping on the floor.' }]);
    expect(compare(things, drawn([dog], [{ thing: 'dog', place: 'floor' }])).off).toEqual([]);
  });

  it('is told to the server with what has a color left to say, and never what it is', () => {
    const things: Placed[] = [{ thing: 'dog', state: 'sleeping', color: 'green' }, { thing: 'egg', place: 'in', of: 'basket' }, { thing: 'basket' }];
    const sent = pictureSent({ things, waits: true }, drawn([dog, { thing: 'basket' }, { thing: 'hat' }]));
    expect(sent.drawing.map((d) => [d.thing, d.waiting])).toEqual([['dog', true], ['basket', true], ['hat', true]]);
    expect(sent).toMatchObject({ things: 3, told: 3, uncolored: ['dog'] });
    expect(JSON.stringify(sent)).not.toContain('green');
  });
});

describe('what somebody has on', () => {
  const HER: Placed = { thing: 'woman', state: 'sad', wear: { dress: 'red', shoes: 'black' } };
  const ROOM_OF: Placed[] = [{ thing: 'wall', color: 'pink' }, { thing: 'floor' }, HER];
  const told = (...lines: Change[][]) => drawingOf({ lines: lines.map(theirs) }, { things: ROOM_OF, waits: true });

  it('is said in a sentence of its own', () => {
    expect(factsOf(HER)).toEqual(['The woman is sad.', 'The woman is wearing a red dress and black shoes.']);
    expect(factsOf({ thing: 'wall', color: 'pink' })).toEqual(['The wall is pink.']);
  });

  it('is penciled in until it is said, a piece at a time', () => {
    expect(told([{ thing: 'woman' }])).toEqual([{ thing: 'woman', wear: {} }]);
    const some = told([{ thing: 'woman', garment: 'shirt', color: 'red' }], [{ thing: 'woman', garment: 'shoes' }]);
    expect(some).toEqual([{ thing: 'woman', wear: { shirt: 'red', shoes: '' } }]);
    // A dress takes the shirt's place, and something can be taken off.
    expect(withChanges(some, [{ thing: 'woman', garment: 'dress', color: 'red' }, { thing: 'woman', garment: 'shoes', gone: true }])[0]!.wear).toEqual({ dress: 'red' });
    // A picture from before clothes has everybody as they were.
    expect(drawingOf({ lines: [theirs([{ thing: 'woman' }])] }, { things: [{ thing: 'woman', state: 'sad' }] })).toEqual([{ thing: 'woman' }]);
  });

  it('is asked for until all of it is told, and so is the wall', () => {
    expect(pictureSent({ things: ROOM_OF }, told([{ thing: 'woman', state: 'sad' }]))).toMatchObject({ things: 3, told: 1, uncolored: ['wall'], undressed: ['woman'] });
    const all = told([{ thing: 'woman', state: 'sad' }, { thing: 'woman', garment: 'dress', color: 'red' }, { thing: 'woman', garment: 'shoes', color: 'black' }, { thing: 'wall', color: 'pink' }]);
    expect(pictureSent({ things: ROOM_OF }, all)).toMatchObject({ things: 3, told: 3, uncolored: [], undressed: [] });
    expect(compare(ROOM_OF, all)).toEqual({ same: 4, of: 4, off: [] });
  });

  it('counts each piece, and says what is wrong in one sentence', () => {
    const wrong = told([{ thing: 'woman', state: 'sad' }, { thing: 'woman', garment: 'dress', color: 'blue' }, { thing: 'wall', color: 'pink' }]);
    expect(compare(ROOM_OF, wrong)).toEqual({ same: 2, of: 4, off: [{ thing: 'woman', what: 'wears', said: 'The woman is wearing a red dress and black shoes.' }] });
    const hat = told([{ thing: 'woman', state: 'sad' }, ...(['dress', 'shoes', 'hat'] as const).map((garment): Change => ({ thing: 'woman', garment, color: garment === 'dress' ? 'red' : 'black' })), { thing: 'wall', color: 'pink' }]);
    expect(compare(ROOM_OF, hat).off).toEqual([{ thing: 'woman', what: 'wears', said: "The woman isn't wearing a black hat." }]);
  });

  it('leaves a white floor out, until it is painted another color', () => {
    const painted = told([{ thing: 'floor', color: 'green' }]);
    expect(compare(ROOM_OF, painted).off).toContainEqual({ thing: 'floor', what: 'looks', said: 'The floor is white.' });
  });

  it('is read back as it was saved', () => {
    expect(readTold(JSON.parse(JSON.stringify({ things: ROOM_OF })))).toEqual({ things: ROOM_OF });
    expect(readChanges([{ thing: 'woman', garment: 'hat', color: 'red' }, { thing: 'woman', garment: 'cape', gone: true }, { thing: 'dog', garment: 'hat' }])).toEqual([{ thing: 'woman', garment: 'hat', color: 'red' }]);
  });
});

describe('a color', () => {
  const only = (p: Placed, d: Placed) => compare([p], [d]).off.map((o) => o.said);

  it('is something to say when it is not the usual one', () => {
    expect(only({ thing: 'banana', color: 'blue' }, { thing: 'banana' })).toEqual(['The blue bananas are on the floor.']);
    expect(only({ thing: 'banana', color: 'blue' }, { thing: 'banana', color: 'blue' })).toEqual([]);
  });

  it('need not be said when it is, and may be by any name for it', () => {
    expect(only({ thing: 'egg' }, { thing: 'egg' })).toEqual([]);
    for (const color of THINGS.egg.usual!) expect(only({ thing: 'egg' }, { thing: 'egg', color })).toEqual([]);
    expect(only({ thing: 'cat', state: 'sitting' }, { thing: 'cat', color: 'green' })).toEqual(['The orange cat is sitting on the floor.']);
  });

  it('of a table with something on it is one more thing to say', () => {
    expect(toSay([{ thing: 'table', color: 'pink' }, CAT])).toHaveLength(2);
  });
});

describe('being like the last ones', () => {
  it('counts the same thing in the same place or color for more than the thing', () => {
    const hat: Placed = { thing: 'hat', place: 'on', of: 'bed', color: 'blue' };
    const like = (p: Placed) => sameness([p], [[hat]]);
    expect(like({ thing: 'book' })).toBe(0);
    expect(like(hat)).toBeGreaterThan(like({ ...hat, color: 'red' }));
    expect(like({ ...hat, color: 'red' })).toBeGreaterThan(like({ thing: 'hat' }));
    expect(sameness([hat], [[], [hat]])).toBeLessThan(like(hat));
  });
});

describe('reading one back', () => {
  it('gives back a picture as it was saved, and nothing for one it has no drawing for', () => {
    expect(readTold(JSON.parse(JSON.stringify({ things: ROOM })))).toEqual({ things: ROOM });
    expect(readTold({ things: [{ thing: 'unicorn' }] })).toBeUndefined();
    expect(readTold({ things: [] })).toBeUndefined();
    expect(readTold(null)).toBeUndefined();
    expect(readTold({})).toBeUndefined();
  });

  it('keeps only what this app can draw of a change', () => {
    expect(readChanges([{ thing: 'unicorn' }, { thing: 'cat', state: 'flying', color: 'beige', place: 'on', of: 'dog' }, { thing: 'man', color: 'red' }, null, { thing: 'cat', gone: true }])).toEqual([{ thing: 'cat' }, { thing: 'man' }, { thing: 'cat', gone: true }]);
    expect(readChanges([{ thing: 'cat', place: 'floor' }])).toEqual([{ thing: 'cat', place: 'floor' }]);
    expect(readChanges(undefined)).toEqual([]);
  });
});
