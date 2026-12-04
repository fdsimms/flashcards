import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { ankiDayStart, ankiToday, cardOrd, fnvHash, gatherNew, intersperse, isBehind, mix, relativeRetrievability, sortNew, sortReviews, type SortContext } from '../../src/core/order';
import type { Card } from '../../src/core/types';
import { NOW, omniNote } from '../support/fixtures';

const H = 4;
const [base] = makeCards(omniNote(), NOW);
const card = (id: string, over: Partial<Card> = {}, sched: Partial<Card['sched']> = {}): Card =>
  ({ ...base, id, noteId: id, ...over, sched: { ...base.sched, ...sched } });
const ctx = (decks: Record<string, string> = {}): SortContext => ({
  now: NOW, dayStartsAtHour: H, deckOf: (c) => decks[c.id] ?? 'D', noteOf: (c) => c.noteId, weightsOf: () => [],
});

describe("Anki's study order", () => {
  it("hashes as Anki's SQL fnvhash does", () => {
    // Values from Anki's own `SELECT fnvhash(...)`, which returns the signed 64-bit value.
    expect(BigInt.asIntN(64, fnvHash(1794408858017n, 812n))).toBe(-6872340400651583589n);
    expect(BigInt.asIntN(64, fnvHash(7n))).toBe(5465015992139406178n);
  });

  it('hashes as FNV-1a over 64-bit BigInts, for any mix of numbers and text', () => {
    // fnvHash works in 16-bit limbs for speed; this is the definition it has to match.
    const reference = (...values: (bigint | string)[]) => {
      const MASK = (1n << 64n) - 1n;
      let h = 0xcbf29ce484222325n;
      const step = (byte: number) => { h = ((h ^ BigInt(byte)) * 0x100000001b3n) & MASK; };
      for (const v of values) {
        if (typeof v === 'string') for (let i = 0; i < v.length; i++) step(v.charCodeAt(i) & 0xff);
        else { let x = BigInt.asUintN(64, v); for (let i = 0; i < 8; i++) { step(Number(x & 0xffn)); x >>= 8n; } }
      }
      return h;
    };
    let seed = 0x2545f491;
    const next = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed; };
    const inputs: (bigint | string)[][] = [[], [''], [0n], [-1n], [(1n << 63n) - 1n], [-(1n << 63n)], ['2026-11-11'], ['ภาษาไทย', 42n]];
    for (let i = 0; i < 300; i++) {
      const big = (BigInt(next()) << 32n | BigInt(next())) - (1n << 63n);
      const text = String.fromCharCode(...Array.from({ length: next() % 12 }, () => next() % 0x3000));
      inputs.push([big], [big, BigInt(next() % 100000)], [text], [big, text]);
    }
    for (const values of inputs) expect(fnvHash(...values)).toBe(reference(...values));
  });

  it("spaces one list through another as Anki's Intersperser does", () => {
    // Anki's own test vectors (rslib intersperser.rs).
    expect(intersperse([1, 2, 3], [11, 22])).toEqual([1, 11, 2, 22, 3]);
    expect(intersperse([1, 2, 3], [11, 22, 33, 44, 55, 66])).toEqual([11, 1, 22, 33, 2, 44, 55, 3, 66]);
    expect(mix([1, 2], [11], 1)).toEqual([1, 2, 11]);
    expect(mix([1, 2], [11], 2)).toEqual([11, 1, 2]);
  });

  it('reads the template ordinal from the kind', () => {
    expect(cardOrd(card('a', { kind: 't2' }))).toBe(2);
    expect(cardOrd(card('a', { kind: 'reverse' }))).toBe(1);
    expect(cardOrd(card('a', { kind: 'forward' }))).toBe(0);
  });

  it('gathers new cards deck by deck in position order, and sorts them by template', () => {
    const cards = [
      card('b1', { kind: 'reverse', position: 1 }), card('b0', { kind: 'forward', position: 1 }),
      card('a5', { kind: 'forward', position: 5 }), card('c2', { kind: 'forward', position: 2 }),
    ];
    const decks = { b1: 'P::Two', b0: 'P::Two', a5: 'P', c2: 'P::One' };
    const gathered = gatherNew(cards, 0, ctx(decks), () => true);
    // The parent's cards first, then each subdeck in name order; within a deck by position, then template.
    expect(gathered.map((c) => c.id)).toEqual(['a5', 'c2', 'b0', 'b1']);
    // The default sort (by template) keeps that order within each template.
    expect(sortNew(gathered, 0, ctx(decks)).map((c) => c.id)).toEqual(['a5', 'c2', 'b0', 'b1']);
    expect(gatherNew(cards, 1, ctx(decks), () => true).map((c) => c.id)).toEqual(['b0', 'b1', 'c2', 'a5']);
    expect(gatherNew(cards, 2, ctx(decks), () => true).map((c) => c.id)).toEqual(['a5', 'c2', 'b0', 'b1']);
    // A deck whose limit is spent is passed over; the next one is still gathered.
    expect(gatherNew(cards, 0, ctx(decks), (c) => c.id !== 'a5').map((c) => c.id)).toEqual(['c2', 'b0', 'b1']);
  });

  it('stops asking about cards once nothing more can be taken, in either gather', () => {
    const cards = [card('a1', { position: 1 }), card('b2', { position: 2 }), card('c3', { position: 3 })];
    const decks = { a1: 'P', b2: 'P::One', c3: 'P::Two' };
    for (const priority of [0, 1]) {
      const asked: string[] = [];
      let n = 0;
      const gathered = gatherNew(cards, priority, ctx(decks), (c) => { asked.push(c.id); return ++n > 0; }, () => n >= 2);
      expect(gathered.map((c) => c.id)).toEqual(['a1', 'b2']);
      expect(asked).toEqual(['a1', 'b2']);
    }
    // Full from the start: nothing is asked about.
    expect(gatherNew(cards, 0, ctx(decks), () => { throw new Error('asked'); }, () => true)).toEqual([]);
  });

  it('sorts reviews by due day by default, then by a stable shuffle', () => {
    const day = (d: number) => new Date(2026, 10, d, 9).toISOString();
    const cards = [card('x', {}, { due: day(11), state: 2 }), card('y', {}, { due: day(9), state: 2 }), card('z', {}, { due: day(10), state: 2 })];
    expect(sortReviews(cards, 0, ctx()).map((c) => c.id)).toEqual(['y', 'z', 'x']);
    expect(sortReviews(cards, 3, ctx()).map((c) => c.id)).toHaveLength(3);
    const ivl = [card('s', {}, { state: 2, scheduledDays: 3 }), card('l', {}, { state: 2, scheduledDays: 30 })];
    expect(sortReviews(ivl, 4, ctx()).map((c) => c.id)).toEqual(['l', 's']);
    // The same shuffle all day.
    expect(sortReviews(cards, 8, ctx())).toEqual(sortReviews([...cards].reverse(), 8, ctx()));
  });

  it("orders relative overdueness as Anki's FSRS does: time since the last answer against the interval FSRS gives now", () => {
    const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86400000).toISOString(); // day-ms-ok: an elapsed time
    const reviewed = (id: string, stability: number, ago: number) => card(id, {}, { state: 2, stability, difficulty: 5, scheduledDays: Math.round(stability), lastReview: daysAgo(ago), due: NOW.toISOString() });
    // At the default retention the interval is the stability, so the key is minus elapsed over stability.
    expect(relativeRetrievability(reviewed('a', 10, 10), NOW, [], 0.9)).toBeCloseTo(-1, 4);
    expect(relativeRetrievability(reviewed('a', 10, 25), NOW, [], 0.9)).toBeCloseTo(-2.5, 4);
    // A lower desired retention gives a longer interval, so the same wait is less overdue.
    expect(relativeRetrievability(reviewed('a', 10, 10), NOW, [], 0.8)).toBeGreaterThan(-1);
    const cards = [reviewed('twice', 10, 20), reviewed('thrice', 2, 6), reviewed('onTime', 50, 50)];
    expect(sortReviews(cards, 12, ctx()).map((c) => c.id)).toEqual(['thrice', 'twice', 'onTime']);
    // Each card's own deck's retention decides, when the context has it.
    const strict = { ...ctx(), retentionOf: (c: Card) => (c.id === 'onTime' ? 0.99 : 0.9) };
    expect(sortReviews(cards, 12, strict).map((c) => c.id)[0]).toBe('onTime');
    // Without a memory state, Anki's older rule: days since it was scheduled over its interval.
    const bare = card('bare', {}, { state: 2, stability: 0, scheduledDays: 4, lastReview: null, due: new Date(2026, 10, 7, 12).toISOString() });
    expect(relativeRetrievability(bare, NOW, [], 0.9)).toBeCloseTo(-(8 + 0.001) / 4, 4);
  });
  it("works a card's shuffle out again when its mod or the day changes, not from the last sort's", () => {
    // The shuffle is kept per card object between sorts; a card changed in place mustn't keep its old one.
    const ids = (cs: Card[]) => cs.map((c) => c.id);
    const anki = Array.from({ length: 12 }, (_, i) => card(`a${i}`, { ankiId: String(1700000000000 + i), ankiMod: 1 }, { state: 2 }));
    const before = ids(sortReviews(anki, 8, ctx()));
    for (const c of anki) c.ankiMod = 2;
    const fresh = anki.map((c) => ({ ...c }));
    expect(ids(sortReviews(anki, 8, ctx()))).toEqual(ids(sortReviews(fresh, 8, ctx())));
    expect(ids(sortReviews(anki, 8, ctx()))).not.toEqual(before);
    // Franki's own cards shuffle by the study day (a later one: FNV mixes its last bytes only lightly, as Anki's does).
    const own = Array.from({ length: 12 }, (_, i) => card(`f${i}`, {}, { state: 2 }));
    const later = { ...ctx(), now: new Date(2027, 4, 20, 12) };
    expect(ids(sortReviews(own, 8, later))).toEqual(ids(sortReviews(own.map((c) => ({ ...c })), 8, later)));
    expect(ids(sortReviews(own, 8, ctx()))).not.toEqual(ids(sortReviews(own, 8, later)));
  });
});

describe('catching up', () => {
  const due = (d: Date, state = 2) => card('a', {}, { state, due: d.toISOString() });
  it('is on while a review from an earlier study day waits', () => {
    expect(isBehind([due(new Date(2026, 10, 10, 12))], NOW, H)).toBe(true);
    // 3 AM today is still yesterday's study day.
    expect(isBehind([due(new Date(2026, 10, 11, 3))], NOW, H)).toBe(true);
  });
  it("isn't for reviews due today or later, learning cards, or a filtered deck's cards", () => {
    expect(isBehind([due(new Date(2026, 10, 11, 5)), due(new Date(2026, 10, 12, 12))], NOW, H)).toBe(false);
    expect(isBehind([due(new Date(2026, 10, 10, 12), 1), due(new Date(2026, 10, 10, 12), 0)], NOW, H)).toBe(false);
    expect(isBehind([card('f', { filteredDeck: 'F', filteredDue: -100000 }, { state: 2, due: new Date(2026, 10, 1, 12).toISOString() })], NOW, H)).toBe(false);
  });
});

describe("Anki's own shuffles, reproduced", () => {
  // Recorded from Anki 26.09.4's get_queued_cards (Python `anki`), on day 0 of a collection:
  // id -> [queue, due, mod, note id].
  const anki: Record<string, [number, number, number, number]> = {
    '1794437578881': [2, 0, 1794437578, 1794437578880], '1794437578883': [2, 0, 1794437578, 1794437578883],
    '1794437578884': [2, 0, 1794437578, 1794437578884], '1794437578885': [2, 0, 1794437578, 1794437578885],
    '1794437578886': [2, 0, 1794437578, 1794437578886], '1794437578887': [2, 0, 1794437578, 1794437578887],
    '1794437578888': [0, 7, 1794437578, 1794437578888], '1794437578889': [0, 8, 1794437578, 1794437578889],
    '1794437578890': [0, 9, 1794437578, 1794437578890], '1794437578891': [0, 10, 1794437578, 1794437578891],
    '1794437578892': [0, 11, 1794437578, 1794437578892], '1794437578893': [0, 12, 1794437578, 1794437578893],
  };
  const cards = Object.entries(anki).map(([id, [queue, due, mod, nid]]) =>
    card(id, { ankiId: id, ankiMod: mod, noteId: String(nid), kind: 'forward', position: queue === 0 ? due : undefined },
      { state: queue === 0 ? 0 : 2, due: NOW.toISOString() }));
  const reviews = cards.filter((c) => c.sched.state === 2);
  const fresh = cards.filter((c) => c.sched.state === 0);
  const c0 = { ...ctx(), ankiToday: 0 };
  const ids = (list: Card[]) => list.map((c) => Number(c.id));
  const REVIEWS = [1794437578887, 1794437578886, 1794437578884, 1794437578881, 1794437578885, 1794437578883];

  it('orders reviews by fnvhash(id, mod), as Anki does', () => {
    expect(ids(sortReviews(reviews, 0, c0))).toEqual(REVIEWS);
    expect(ids(sortReviews(reviews, 8, c0))).toEqual(REVIEWS);
  });

  it("gathers new cards at random by knuth_salt(today), as Anki's SQL does", () => {
    const random = [1794437578893, 1794437578892, 1794437578888, 1794437578890, 1794437578891, 1794437578889];
    expect(ids(gatherNew(fresh, 4, c0, () => true))).toEqual(random);
    expect(ids(gatherNew(fresh, 3, c0, () => true))).toEqual(random);
  });

  it("sorts gathered new cards by a random note, as Anki's sort_new does", () => {
    const gathered = gatherNew(fresh, 0, c0, () => true);
    expect(ids(sortNew(gathered, 3, c0))).toEqual([1794437578888, 1794437578890, 1794437578891, 1794437578889, 1794437578893, 1794437578892]);
  });

  it("numbers days as Anki does, from the creation date in its own time zone", () => {
    const crt = Date.UTC(2026, 10, 11, 4) / 1000; // created at 4 AM, UTC (creationOffset 0)
    expect(ankiToday(new Date(2026, 10, 20, 12, 0), 4, crt, 0)).toBe(9);
    expect(ankiToday(new Date(2026, 10, 20, 3, 0), 4, crt, 0)).toBe(8);
    expect(ankiToday(NOW, 4, undefined)).toBeUndefined();
    // Anki stamps the creation at 4 AM whatever the rollover; the creation's date counts as it is.
    expect(ankiToday(new Date(2026, 10, 20, 12, 0), 6, crt, 0)).toBe(9);
    expect(ankiToday(new Date(2026, 10, 20, 5, 0), 6, crt, 0)).toBe(8);
  });

  it('places each Anki day at the start of the study day it numbers, across daylight saving', () => {
    const crt = Math.floor(new Date(2025, 6, 1, 4).getTime() / 1000);
    for (const h of [0, 4, 6]) {
      for (let day = 0; day < 500; day += 7) {
        const start = ankiDayStart(day, h, crt);
        expect(start.getHours()).toBe(h);
        expect(ankiToday(start, h, crt)).toBe(day);
        expect(ankiToday(new Date(start.getTime() - 1), h, crt)).toBe(day - 1);
      }
    }
  });
});
