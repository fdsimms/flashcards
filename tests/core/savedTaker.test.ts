import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { BUILD_TRIES, sameSession, savedTaker, withSavedCards, withSavedNotes, type Saved } from '../../src/core/savedTaker';
import type { Card, Note } from '../../src/core/types';
import { NOW, omniNote } from '../support/fixtures';

const base = makeCards(omniNote(), NOW)[0];
const card = (id: string, over: Partial<Card> = {}): Card => ({ ...base, id, ...over });
const answered = (c: Card): Card => ({ ...c, sched: { ...c.sched, reps: c.sched.reps + 1 } });
const note = (id: string, over: Partial<Note> = {}): Note => ({ ...omniNote(), id, ...over });

describe('withSavedCards', () => {
  const [a, b] = [card('a', { suspended: true }), card('b')];
  const wrote = (cards: Card[], notes: Note[] = []): Saved => ({ cards, notes });

  it('puts each saved card in place, and a new one last', () => {
    const released = { ...a, suspended: false };
    expect(withSavedCards([a, b], wrote([card('new', { noteId: 'made' }), released], [note('made')])).map((c) => [c.id, c.suspended])).toEqual([['a', false], ['b', false], ['new', false]]);
    expect(withSavedCards([a, b], wrote([released]))[1]).toBe(b);
  });

  it('changes nothing when no card was saved', () => {
    const cards = [a, b];
    expect(withSavedCards(cards, wrote([]))).toBe(cards);
  });

  it('keeps a card answered since it was saved, and one forgotten since', () => {
    const now = answered(b);
    expect(withSavedCards([a, now], wrote([{ ...b, suspended: true }]))[1]).toBe(now);
    expect(withSavedCards([b], wrote([answered(b)]))[0]).toBe(b);
  });

  it('leaves out a card deleted since it was saved', () => {
    expect(withSavedCards([a], wrote([{ ...b, suspended: true }]))).toEqual([a]);
  });

  it('keeps a bury and a flag put on a card since it was saved', () => {
    const now = { ...a, flag: 2, buriedAt: NOW.toISOString() };
    expect(withSavedCards([now], wrote([{ ...a, suspended: false }]))).toEqual([{ ...now, suspended: false }]);
  });
});

it('withSavedNotes puts the saved notes in, in a new Map, and gives the same one back with none', () => {
  const notes = new Map([['a', note('a')], ['b', note('b')]]);
  const next = withSavedNotes(notes, [note('b', { tags: ['skill::covered'] }), note('c')]);
  expect([...next.values()].map((n) => [n.id, n.tags])).toEqual([['a', ['noun']], ['b', ['skill::covered']], ['c', ['noun']]]);
  expect(notes.get('b')?.tags).toEqual(['noun']);
  expect(withSavedNotes(notes, [])).toBe(notes);
});

it('sameSession compares each thing a queue is built from by identity', () => {
  const cards: Card[] = [];
  expect(sameSession({ cards, now: 1 }, { cards, now: 1 })).toBe(true);
  expect(sameSession({ cards, now: 1 }, { cards: [], now: 1 })).toBe(false);
  expect(sameSession({ cards, now: 1 }, { cards, now: 2 })).toBe(false);
  expect(sameSession({ cards }, null)).toBe(false);
});

describe('savedTaker', () => {
  interface Session { cards: Card[]; notes: Map<string, Note>; now: number }

  /** A session on screen, taking saved cards in as Review does. `during` runs once a build has started. */
  function review(o: { during?: (r: { s: Session | null; open: boolean }, build: number) => void; fails?: boolean; none?: boolean } = {}) {
    const r = { s: (o.none ? null : { cards: [card('a', { suspended: true }), card('b')], notes: new Map([['a', note('a')]]), now: 1 }) as Session | null, open: true };
    const shown: { saved: Saved; ids?: string[]; from?: Session }[] = [];
    let builds = 0;
    const take = savedTaker<Session, string[]>({
      drawn: () => r.s, open: () => r.open,
      *build(session) {
        const build = ++builds;
        yield;
        o.during?.(r, build);
        yield;
        if (o.fails) throw new Error('no queue');
        return session.cards.filter((c) => !c.suspended).map((c) => `${c.id}${c.sched.reps}`);
      },
      show: (saved, ahead) => {
        shown.push({ saved, ids: ahead?.build, from: ahead?.from });
        if (r.s) r.s = ahead?.session ?? { ...r.s, cards: withSavedCards(r.s.cards, saved), notes: withSavedNotes(r.s.notes, saved.notes) };
      },
    });
    return { r, shown, take, builds: () => builds };
  }
  const released: Saved = { cards: [card('a')], notes: [note('x')] };

  it('takes the cards in with the queue they make', async () => {
    const t = review();
    const from = t.r.s;
    await t.take(released);
    expect(t.shown.map((x) => x.ids)).toEqual([['a0', 'b0']]);
    expect(t.shown[0].from).toBe(from);
    expect([...t.r.s!.notes.keys()]).toEqual(['a', 'x']);
  });

  it('builds again from the session as it is once an answer lands meanwhile', async () => {
    const t = review({ during: (r, build) => { if (build === 1) r.s = { ...r.s!, cards: r.s!.cards.map((c) => (c.id === 'b' ? answered(c) : c)) }; } });
    await t.take(released);
    expect(t.builds()).toBe(2);
    expect(t.shown.map((x) => x.ids)).toEqual([['a0', 'b1']]);
  });

  it("takes in what a second pass saves while the first's queue is being built, all at once", async () => {
    let second: Promise<void> | undefined;
    const t = review({ during: (_, build) => { if (build === 1) second = t.take({ cards: [card('c', { noteId: 'c' })], notes: [note('c')] }); } });
    await t.take(released);
    await second;
    expect(t.shown.map((x) => x.ids)).toEqual([['a0', 'b0', 'c0']]);
    expect(t.shown[0].saved.notes.map((n) => n.id)).toEqual(['x', 'c']);
  });

  it('takes the cards in without a queue when the session never holds still, it fails, or there is none', async () => {
    const busy = review({ during: (r) => { r.s = { ...r.s!, now: r.s!.now + 1 }; } });
    await busy.take(released);
    expect(busy.builds()).toBe(BUILD_TRIES);
    const failing = review({ fails: true });
    await failing.take(released);
    expect(failing.builds()).toBe(1);
    const none = review({ none: true });
    await none.take(released);
    for (const t of [busy, failing, none]) expect(t.shown).toEqual([{ saved: released, ids: undefined, from: undefined }]);
  });

  it('is ready for the next pass once done', async () => {
    const t = review();
    await t.take(released);
    await t.take({ cards: [card('b', { suspended: true })], notes: [] });
    expect(t.shown.map((x) => x.ids)).toEqual([['a0', 'b0'], ['a0']]);
  });

  it('stops when the session is closed', async () => {
    const t = review({ during: (r) => { r.open = false; } });
    await t.take(released);
    expect(t.shown).toEqual([]);
  });
});
