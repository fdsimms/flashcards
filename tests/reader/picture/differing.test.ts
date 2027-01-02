import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../../src/reader/api';
import { claim, differencesIn, differingAnswer, differingSent, foundBy, howSpotted, makeDifferences, makeTheirs, notFound, readDiffering, TO_FIND, type Differences } from '../../../src/reader/picture/differing';
import { makePicture, type Change, type Placed } from '../../../src/reader/picture/picture';
import { canBe, COLORS, THINGS, WORD_IDS, type KnownWord } from '../../../src/reader/picture/things';
import type { ChatLine } from '../../../src/reader/situations';
import { randomFrom } from '../../support/randomFrom';

const MINE: Placed[] = [
  { thing: 'table' }, { thing: 'shirt', color: 'red', place: 'on', of: 'table' }, { thing: 'cat', place: 'under', of: 'table', state: 'sleeping' },
  { thing: 'door', state: 'open' }, { thing: 'woman', state: 'smiling' }, { thing: 'shoes', color: 'blue' }, { thing: 'hat' },
];
const HERS: Placed[] = [
  { thing: 'table' }, { thing: 'shirt', color: 'green', place: 'on', of: 'table' }, { thing: 'cat', place: 'under', of: 'table', state: 'sitting' },
  { thing: 'door', state: 'open' }, { thing: 'woman', state: 'smiling' }, { thing: 'shoes', color: 'blue' },
];
const TWO: Differences = { game: 'differ', things: MINE, theirs: HERS, found: [] };
const theirs = (...draw: Change[]): ChatLine => ({ speaker: 'them', turn: { line: 'x', english: '', words: [], unknown: [], done: false, audio: null, draw } satisfies SituationTurn });
const said = (...draw: Change[]) => ({ lines: [theirs(), { speaker: 'you', text: 'y' } as ChatLine, theirs(...draw)] });
const GREEN: Change = { thing: 'shirt', color: 'green' };

describe('making the two pictures', () => {
  it('has three things different, each a thing of the learner\'s own, each something that can be', () => {
    const random = randomFrom(11);
    const ways = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const known = new Set<KnownWord>([...WORD_IDS, ...COLORS].filter(() => random() < .5));
      const two = makeDifferences(() => makePicture(known, random), random);
      const off = differencesIn(two);
      expect(off).toHaveLength(TO_FIND);
      expect(new Set(off.map((o) => o.what)).size).toBeGreaterThan(1);
      for (const w of ['missing', 'where'] as const) expect(off.filter((o) => o.what === w).length).toBeLessThan(2);
      for (const o of off) ways.add(o.what);
      for (const t of two.theirs) {
        expect(two.things.some((p) => p.thing === t.thing)).toBe(true);
        if (t.place) expect(canBe(t.thing, t.place, t.of!) && two.theirs.some((p) => p.thing === t.of)).toBe(true);
        if (t.state) expect(THINGS[t.thing].states).toContain(t.state);
        expect(t.state === 'running' && !!t.place).toBe(false);
      }
    }
    expect([...ways].sort()).toEqual(['color', 'missing', 'state', 'wear', 'where']);
  });

  it('asks for another picture when there is too little in one to change', () => {
    expect(makeTheirs([{ thing: 'table' }, { thing: 'window' }, { thing: 'door', state: 'open' }], randomFrom(1))).toBeNull();
  });
});

describe('finding what is different', () => {
  it('is only once the friend has said how it is in theirs', () => {
    expect(claim(said(), TWO, 'shirt', 'Mali')).toEqual({ note: 'Ask Mali about the shirt first.', ask: true });
    expect(claim(said({ thing: 'shirt', place: 'on', of: 'table' }), TWO, 'shirt', 'Mali')).toEqual({ note: 'Ask Mali more about the shirt.', ask: true });
    expect(claim(said(GREEN), TWO, 'shirt', 'Mali')).toEqual({ found: ['shirt'] });
    expect(claim(said(GREEN), { ...TWO, found: ['shirt'] }, 'shirt', 'Mali')).toEqual({ found: ['shirt'] });
    expect(claim(said({ thing: 'hat', gone: true }), TWO, 'hat', 'Mali')).toEqual({ found: ['hat'] });
  });

  it('says when it is the same in both', () => {
    expect(claim(said({ thing: 'woman', state: 'smiling' }), TWO, 'woman', 'Mali')).toEqual({ note: 'The woman is the same in both.', ask: false });
    expect(claim(said({ thing: 'shoes', color: 'blue' }), TWO, 'shoes', 'Mali')).toEqual({ note: 'The shoes are the same in both.', ask: false });
    expect(claim(said(), TWO, 'woman', 'Mali')).toEqual({ note: 'Ask Mali about the woman first.', ask: true });
  });

  it('is by where a thing is when that is what is different', () => {
    const moved: Differences = { ...TWO, theirs: HERS.map((p) => (p.thing === 'cat' ? { ...p, place: 'on' as const } : p)) };
    expect(claim(said({ thing: 'cat', state: 'sitting' }), moved, 'cat', 'Mali')).toHaveProperty('note');
    expect(claim(said({ thing: 'cat', place: 'on', of: 'table' }), moved, 'cat', 'Mali')).toEqual({ found: ['cat'] });
  });

  it('can be one thing somebody has on, or the wall', () => {
    const her = (dress: 'red' | 'blue'): Placed => ({ thing: 'woman', state: 'sad', wear: { dress, shoes: 'black' } });
    const two: Differences = { game: 'differ', things: [{ thing: 'wall', color: 'pink' }, her('red')], theirs: [{ thing: 'wall', color: 'green' }, her('blue')], found: [] };
    expect(differencesIn(two)).toEqual([{ thing: 'wall', what: 'color' }, { thing: 'woman', what: 'wear', garment: 'dress' }]);
    const dress: Change = { thing: 'woman', garment: 'dress', color: 'blue' };
    expect(claim(said(dress), two, 'woman.dress', 'Mali')).toEqual({ found: ['woman'] });
    expect(claim(said(dress), two, 'woman', 'Mali')).toEqual({ found: ['woman'] });
    expect(claim(said({ thing: 'woman', state: 'sad' }), two, 'woman.dress', 'Mali')).toEqual({ note: 'Ask Mali about the dress first.', ask: true });
    expect(claim(said({ thing: 'woman', garment: 'shoes', color: 'black' }), two, 'woman.shoes', 'Mali')).toEqual({ note: 'The shoes are the same in both.', ask: false });
    expect(claim(said({ thing: 'wall', color: 'green' }), two, 'wall', 'Mali')).toEqual({ found: ['wall'] });
    expect(notFound(said(dress), two)).toEqual([{ thing: 'wall', said: 'The wall is green.' }, { thing: 'woman', said: 'The woman is wearing a blue dress.' }]);
  });

  it('is undone by going back to before the answer', () => {
    const two = { ...TWO, found: ['shirt' as const] };
    expect(foundBy(said(GREEN), two)).toEqual(['shirt']);
    expect(foundBy({ lines: [theirs()] }, two)).toEqual([]);
  });
});

describe('what the server is sent', () => {
  it("is the friend's picture and what's found, with nothing of the learner's", () => {
    const sent = differingSent(said(GREEN), { ...TWO, found: ['shirt'] });
    expect(sent).toMatchObject({ things: 3, found: ['shirt'] });
    expect(sent.drawing).toHaveLength(HERS.length);
    expect(JSON.stringify(sent)).not.toMatch(/hat|sleeping|"red"/);
  });

  it("has what wasn't found with the feedback, as it is in the friend's picture", () => {
    const two = { ...TWO, found: ['shirt' as const] }, chat = said(GREEN);
    expect(notFound(chat, two)).toEqual([{ thing: 'cat', said: 'The cat is sitting under the table.' }, { thing: 'hat', said: "There isn't a hat." }]);
    expect(differingAnswer(chat, two).shows).toContain('The green shirt is on the table.');
    expect(howSpotted(chat, two, { lines: [] })).toEqual({ found: 1, of: 3, right: 0, lines: 0 });
  });
});

it('is read back as it was saved', () => {
  expect(readDiffering(JSON.parse(JSON.stringify({ ...TWO, found: ['shirt', 'unicorn'] })))).toEqual({ ...TWO, found: ['shirt'] });
  for (const bad of [null, {}, { ...TWO, theirs: [] }, { ...TWO, found: undefined }]) expect(readDiffering(bad)).toBeUndefined();
});
