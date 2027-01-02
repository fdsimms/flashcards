import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../src/reader/api';
import { COVERED, crowding, layOut } from '../../src/reader/picture/layout';
import { toSay, type Change, type Placed } from '../../src/reader/picture/picture';
import { COLORS, GARMENTS, isGround, THING_IDS, THINGS, type KnownWord, type ThingId } from '../../src/reader/picture/things';
import { startPictureChat, type Chat, type ChatLine } from '../../src/reader/situations';
import { FADE_DAYS, type Marks } from '../../src/tools/marks';
import { MAX_KEPT, pictureFor, pictureList, pictureResults, pictureWithMissed, recordPicture } from '../../src/tools/pictureMarks';
import { randomFrom } from '../support/randomFrom';

const NOW = new Date(2026, 11, 31, 12).getTime();
const DAY = 24 * 60 * 60 * 1000;
const LIST = pictureList('th');
const ROOM: Placed[] = [{ thing: 'table' }, { thing: 'cat', place: 'under', of: 'table', state: 'sleeping' }, { thing: 'man', state: 'sad' }, { thing: 'shoes', place: 'on', of: 'table', color: 'red' }];
const theirs = (draw: Change[]): ChatLine => ({ speaker: 'them', turn: { line: 'x', english: '', words: [], unknown: [], done: false, audio: null, draw } satisfies SituationTurn });
const chat = (draw: Change[], over: Partial<Chat> = {}, ...said: string[]): Chat => ({ ...startPictureChat('th', { things: ROOM }), lines: [...said.map((text): ChatLine => ({ speaker: 'you', text })), theirs(draw)], ...over });
const with_ = (...changed: Placed[]): Placed[] => ROOM.map((p) => changed.find((x) => x.thing === p.thing) ?? p);

describe('what a picture missed', () => {
  it('is nothing when the drawing is right', () => {
    expect(pictureResults(chat(ROOM))).toEqual({ missed: [], right: ['thing:cat', 'place:under', 'thing:table', 'state:sleeping', 'thing:man', 'state:sad', 'thing:shoes', 'place:on', 'color:red'] });
  });

  it('is the part that was wrong, not the whole thing', () => {
    expect(pictureResults(chat(with_({ thing: 'cat', place: 'on', of: 'table', state: 'sleeping' }))).missed).toEqual(['place:under']);
    expect(pictureResults(chat(with_({ thing: 'shoes', place: 'on', of: 'table', color: 'blue' }))).missed).toEqual(['color:red']);
    expect(pictureResults(chat(with_({ thing: 'man' }))).missed).toEqual(['state:sad']);
    // On the wrong thing, though in the right way.
    expect(pictureResults(chat([{ thing: 'chair' }, ...with_({ thing: 'shoes', place: 'on', of: 'chair', color: 'red' })])).missed).toEqual(['thing:table']);
    // In the room by itself, and said to be on something.
    expect(pictureResults({ ...chat([{ thing: 'chair' }, { thing: 'cat', place: 'on', of: 'chair', state: 'sleeping' }]), picture: { things: [{ thing: 'cat', state: 'sleeping' }] } }).missed).toEqual(['place:on']);
  });

  it('is only the thing when it was never drawn', () => {
    const { missed, right } = pictureResults(chat(ROOM.filter((p) => p.thing !== 'cat')));
    expect(missed).toEqual(['thing:cat']);
    expect(right).not.toContain('state:sleeping');
  });

  it('is a word asked for in brackets, though the friend drew it', () => {
    const { missed, right } = pictureResults(chat(ROOM, {}, 'แมว[sleeping]อยู่ใต้โต๊ะ', 'มี [the red shoes]'));
    expect(missed.sort()).toEqual(['color:red', 'state:sleeping', 'thing:shoes']);
    expect(right).toContain('thing:cat');
  });

  it('is a thing whose name was asked, though the friend drew it, and nothing else about it', () => {
    const asked = chat(ROOM);
    asked.lines.unshift({ speaker: 'you', text: 'อันนี้เรียกว่าอะไร', about: 'shoes' }, { speaker: 'you', text: 'อันนี้เรียกว่าอะไร', about: 'table' });
    const { missed, right } = pictureResults(asked);
    expect(missed.sort()).toEqual(['thing:shoes', 'thing:table']);
    expect(right).toContain('color:red');
  });
});

describe('what somebody has on, missed', () => {
  const things: Placed[] = [{ thing: 'woman', state: 'sad', wear: { dress: 'red', shoes: 'black' } }];
  const of = (draw: Change[], ...said: ChatLine[]) => pictureResults({ ...chat(draw), lines: [...said, theirs(draw)], picture: { things } });
  const dressed: Change[] = [{ thing: 'woman', state: 'sad' }, { thing: 'woman', garment: 'dress', color: 'red' }, { thing: 'woman', garment: 'shoes', color: 'black' }];

  it('is the color that was wrong, or the one never said', () => {
    expect(of(dressed)).toEqual({ missed: [], right: ['thing:dress', 'color:red', 'thing:shoes', 'color:black', 'thing:woman', 'state:sad'] });
    expect(of([dressed[0]!, { thing: 'woman', garment: 'dress', color: 'blue' }]).missed.sort()).toEqual(['color:red', 'thing:shoes']);
  });

  it('is one whose name was asked by tapping it', () => {
    expect(of(dressed, { speaker: 'you', text: 'x', about: 'woman.dress' }).missed).toEqual(['thing:dress']);
  });
});

describe('keeping it', () => {
  const missedCat = chat(ROOM.filter((p) => p.thing !== 'cat'));

  it('is taken off again by saying it right in another picture', () => {
    const once = recordPicture({}, missedCat, NOW);
    expect(once[LIST]).toEqual({ 'thing:cat': { misses: 1, at: NOW } });
    expect(recordPicture(once, chat(ROOM), NOW + DAY)).toEqual({});
  });

  it('is not taken off by a second try at the same one, which can still add to it', () => {
    const once = recordPicture({}, missedCat, NOW);
    const last = { same: 2, of: 3, right: 1, lines: 1, off: ['cat' as const] };
    expect(recordPicture(once, chat(ROOM, { picture: { things: ROOM, last } }), NOW)).toEqual(once);
    expect(recordPicture(once, { ...missedCat, picture: { things: ROOM, last } }, NOW)[LIST]!['thing:cat']!.misses).toBe(2);
  });

  it('counts a conversation once when a line of it is tried again, and leaves other conversations alone', () => {
    expect(recordPicture({}, { ...missedCat, checkFrom: 1 }, NOW)).toEqual({});
    const { picture: _, ...other } = missedCat;
    expect(recordPicture({}, other, NOW)).toEqual({});
  });

  it('keeps the newest ones, so it stays small', () => {
    const others = THING_IDS.filter((id) => !ROOM.some((p) => p.thing === id));
    const full: Marks = { [LIST]: Object.fromEntries(Array.from({ length: MAX_KEPT }, (_, i) => [`thing:${others[i]}`, { misses: 1, at: NOW - (i + 1) * 1000 }])) };
    const after = recordPicture(full, chat([{ thing: 'table' }]), NOW)[LIST]!;
    expect(Object.keys(after)).toHaveLength(MAX_KEPT);
    expect(after).toHaveProperty('thing:cat');
    expect(after).not.toHaveProperty(`thing:${others[MAX_KEPT - 1]}`);
  });
});

describe('the next picture', () => {
  const PARTS = 8;
  const share = (pattern: string, has: (p: Placed) => boolean, at = NOW, also: readonly KnownWord[] = []) => {
    const random = randomFrom(9);
    const all = Array.from({ length: 24 }, () => pictureWithMissed(new Set<KnownWord>(['cat', 'table', 'book', 'man', ...also]), { [pattern]: { misses: 1, at } }, NOW, [], random));
    return all.filter((things) => toSay(things).some(has)).length / all.length;
  };

  // In parts, since each one makes thousands of pictures.
  it.each(Array.from({ length: PARTS }, (_, i) => i))('has a thing that was missed in nearly every one, known word or not (%i)', (part) => {
    for (const id of THING_IDS.filter((_, i) => i % PARTS === part)) expect(share(`thing:${id}`, (p) => p.thing === id || p.of === id || (p.wear !== undefined && id in p.wear)), id).toBeGreaterThan(.8);
  });

  it('has a place or a look that was missed in nearly every one', () => {
    for (const place of ['on', 'under', 'in'] as const) expect(share(`place:${place}`, (p) => p.place === place), place).toBeGreaterThan(.8);
    for (const state of new Set(THING_IDS.flatMap((id) => THINGS[id].states ?? []))) expect(share(`state:${state}`, (p) => p.state === state), state).toBeGreaterThan(.8);
  });

  it('has something worn or a color that was missed in nearly every one', () => {
    for (const garment of GARMENTS) expect(share(`thing:${garment}`, (p) => p.thing === garment || p.wear?.[garment] !== undefined, NOW, ['shirt', 'pants', 'shoes']), garment).toBeGreaterThan(.8);
    for (const color of COLORS) expect(share(`color:${color}`, (p) => p.color === color || Object.values(p.wear ?? {}).includes(color)), color).toBeGreaterThan(.8);
  });

  it('is any picture once that has faded, or when nothing was missed', () => {
    expect(share('thing:shirt', (p) => p.thing === 'shirt', NOW - (FADE_DAYS + 1) * DAY)).toBeLessThan(.6);
    expect(toSay(pictureWithMissed(new Set(), undefined, NOW, [], randomFrom(2))).length).toBeGreaterThanOrEqual(5);
  });
});

describe('one picture after another', () => {
  const known = new Set<ThingId>(THING_IDS);
  const makes = (remember: boolean, many = 40) => {
    const random = randomFrom(4);
    const all: Placed[][] = [];
    for (let i = 0; i < many; i++) all.unshift(pictureWithMissed(known, undefined, NOW, remember ? all.slice(0, 6) : [], random));
    return all;
  };
  const shared = (all: Placed[][]) => all.slice(1).reduce((n, things, i) => n + things.filter((p) => !isGround(p.thing) && all[i]!.some((x) => x.thing === p.thing)).length, 0) / (all.length - 1);

  it('has little of what was in the last ones', () => {
    expect(shared(makes(true))).toBeLessThan(1);
    expect(shared(makes(true))).toBeLessThan(shared(makes(false)) / 2);
  });

  it('has nothing always on the same side, and everything in view', () => {
    const all = makes(true, 200);
    for (const id of ['door', 'bed', 'table', 'tv'] as const) {
      const at = all.flatMap((things) => things.filter((p) => p.thing === id && !p.place).map((p) => p.at!));
      expect(Math.max(...at) - Math.min(...at), id).toBeGreaterThan(100);
    }
    for (const things of all) expect(crowding(layOut(things))).toBeLessThanOrEqual(COVERED);
  });

  it('still has a word that was missed', () => {
    const last = pictureWithMissed(known, undefined, NOW, [], randomFrom(8));
    const missed = { [`thing:${last[1]!.thing}`]: { misses: 1, at: NOW } };
    expect(pictureWithMissed(known, missed, NOW, [last], randomFrom(3)).some((p) => p.thing === last[1]!.thing)).toBe(true);
  });
});

describe('what the other games missed', () => {
  const DAY = { game: 'move' as const, things: [{ thing: 'bed' as const }, { thing: 'basket' as const }], carried: [{ thing: 'shoes' as const }, { thing: 'hat' as const }], cat: 1 };
  const said = (draw: Change[], ...texts: string[]): Chat['lines'] => [...texts.map((text): ChatLine => ({ speaker: 'you', text })), theirs(draw)];

  it('is the place words not used on Moving day, and what was asked for', () => {
    const chat = { picture: DAY, lines: said([{ thing: 'shoes', place: 'under', of: 'bed' }, { thing: 'hat', place: 'on', of: 'bed' }], 'ไว้ [under] เตียง') };
    expect(pictureResults(chat, ['hat'])).toEqual({ missed: ['thing:hat', 'place:under', 'place:in'], right: ['place:on'] });
  });

  it('is not a thing only pointed at', () => {
    const chat = { picture: DAY, lines: [{ speaker: 'you', text: 'ไว้ในนี้', about: 'basket' }, theirs([{ thing: 'shoes', place: 'in', of: 'basket' }])] as Chat['lines'] };
    expect(pictureResults(chat).missed).toEqual(['place:on', 'place:under']);
  });

  it('is what was not found in Spot the difference', () => {
    const two = { game: 'differ' as const, things: ROOM, theirs: with_({ thing: 'man', state: 'smiling' }, { thing: 'shoes', place: 'on', of: 'table', color: 'blue' }), found: ['man' as const] };
    expect(pictureResults({ picture: two, lines: said([{ thing: 'man', state: 'smiling' }]) })).toEqual({ missed: ['thing:shoes'], right: ['thing:man'] });
  });

  it('comes back in any of them', () => {
    const owed = recordPicture({}, { ...startPictureChat('th', DAY), lines: said([]) }, NOW, ['gift'])[LIST];
    expect(owed).toHaveProperty('thing:gift');
    for (let i = 0; i < 20; i++) {
      const day = pictureFor('move', new Set(), owed, NOW, [], randomFrom(i));
      expect(day.game === 'move' && day.carried.some((c) => c.thing === 'gift')).toBe(true);
    }
    expect(pictureFor('differ', new Set(), owed, NOW, [], randomFrom(1)).game).toBe('differ');
    expect(pictureFor('tell', new Set(), owed, NOW, [], randomFrom(1)).game).toBeUndefined();
  });
});
