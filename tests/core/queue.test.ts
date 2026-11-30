import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { treeQueue } from '../../src/core/deckTree';
import { answerCounts, countKind, countsAfterAnswer, dueCounts, introducedTodayCards, isBuried, isDue, nextCard, nextLearningDue, siblingsToBury, studiedToday } from '../../src/core/queue';
import { review } from '../../src/core/scheduler';
import type { Card } from '../../src/core/types';
import { NOW, omniNote } from '../support/fixtures';

const H = 4;

/** One deck holding `cards`, with room to spare, as the review screen would study it. */
function oneDeck(cards: Card[], opts: { now: Date; dayStartsAtHour: number }) {
  return treeQueue('D', {
    cardsByDeck: new Map([['D', cards]]), limitsFor: () => ({ newPerDay: 99, reviewsPerDay: 999 }),
    studiedByDeck: new Map(), skillCards: new Set(), dayStartsAtHour: opts.dayStartsAtHour, now: opts.now,
  });
}

function withSched(card: Card, over: Partial<Card['sched']>): Card {
  return { ...card, sched: { ...card.sched, ...over } };
}

describe('queue', () => {
  it('orders reviews by due day, and mixes new cards in among them', () => {
    const notes = [1, 2, 3, 4].map((i) => ({ ...omniNote(), id: `n${i}` }));
    const cards = notes.flatMap((n) => makeCards(n, NOW));
    cards[0] = withSched(cards[0], { state: 2, due: new Date(2026, 10, 1).toISOString() });
    cards[1] = withSched(cards[1], { state: 2, due: new Date(2026, 9, 1).toISOString() });
    const q = oneDeck(cards, { dayStartsAtHour: H, now: new Date(2027, 0, 1, 12) });
    expect(q.due.map((c) => c.id)).toEqual([cards[1].id, cards[0].id]);
    expect(q.fresh).toHaveLength(2);
    expect(nextCard(q)?.id).toBe(cards[1].id);
    // Anki's default spaces 2 new cards through 2 reviews: review, new, review, new.
    expect(q.order.map((c) => c.sched.state === 0 ? 'new' : 'review')).toEqual(['review', 'new', 'review', 'new']);
  });
  it('shows a review card for its whole study day, not from the minute it falls due', () => {
    const [base] = makeCards(omniNote(), NOW);
    const card = withSched(base, { state: 2, due: new Date(2026, 10, 12, 21, 0).toISOString() });
    expect(isDue(card, new Date(2026, 10, 12, 8, 0), H)).toBe(true);
    // Before the reset hour it's still the 11th's study day, so the 12th's review isn't due yet.
    expect(isDue(card, new Date(2026, 10, 12, 2, 0), H)).toBe(false);
    expect(isDue(card, new Date(2026, 10, 11, 22, 0), H)).toBe(false);
  });
  it('has a review due from the minute its study day starts until the minute it ends, whatever time it was answered', () => {
    const [base] = makeCards(omniNote(), NOW);
    // Answered at 11 PM, at 1 AM (the same study day) and at 4:01 AM (the next), each with a 3-day interval.
    for (const [answered, dueDay] of [[new Date(2026, 10, 9, 23, 0), 12], [new Date(2026, 10, 10, 1, 0), 12], [new Date(2026, 10, 10, 4, 1), 13]] as const) {
      const reviewed = withSched(base, { state: 2, stability: 3, difficulty: 5, reps: 3, scheduledDays: 3, lastReview: new Date(2026, 10, 6, 12).toISOString() });
      const card = withSched(reviewed, review(reviewed.sched, 3, answered, { weights: [], desiredRetention: 0.9, maxInterval: 3 }, { dayStartsAtHour: H }).sched);
      expect(card.sched.scheduledDays).toBe(3);
      expect(isDue(card, new Date(2026, 10, dueDay, 3, 59), H), String(answered)).toBe(false);
      expect(isDue(card, new Date(2026, 10, dueDay, 4, 0), H), String(answered)).toBe(true);
      expect(isDue(card, new Date(2026, 10, dueDay + 1, 3, 59), H), String(answered)).toBe(true);
      expect(oneDeck([card], { dayStartsAtHour: H, now: new Date(2026, 10, dueDay, 3, 59) }).due).toHaveLength(0);
      expect(oneDeck([card], { dayStartsAtHour: H, now: new Date(2026, 10, dueDay, 4, 1) }).due).toHaveLength(1);
    }
  });
  it("reads a card's due again when it changes in place", () => {
    // The parsed due is kept per schedule object; a schedule edited in place mustn't answer from the old one.
    const [base] = makeCards(omniNote(), NOW);
    const card = withSched(base, { state: 2, due: new Date(2026, 10, 11, 9).toISOString() });
    expect(isDue(card, NOW, H)).toBe(true);
    card.sched.due = new Date(2026, 10, 20, 9).toISOString();
    expect(isDue(card, NOW, H)).toBe(false);
  });
  it('holds a learning card to its exact due time', () => {
    const [base] = makeCards(omniNote(), NOW);
    const card = withSched(base, { state: 1, due: new Date(2026, 10, 12, 9, 10).toISOString() });
    expect(isDue(card, new Date(2026, 10, 12, 9, 0), H)).toBe(false);
    expect(isDue(card, new Date(2026, 10, 12, 9, 10), H)).toBe(true);
  });
  it('never counts a new card as due, and leaves out suspended and retired cards', () => {
    const [base] = makeCards(omniNote(), NOW);
    expect(isDue(base, NOW, H)).toBe(false);
    const due = withSched(base, { state: 2, due: NOW.toISOString() });
    expect(oneDeck([{ ...due, suspended: true }], { dayStartsAtHour: H, now: NOW }).due).toHaveLength(0);
    expect(oneDeck([{ ...due, retired: true }], { dayStartsAtHour: H, now: NOW }).due).toHaveLength(0);
    expect(oneDeck([{ ...base, retired: true }], { dayStartsAtHour: H, now: NOW }).fresh).toHaveLength(0);
  });
  it('splits the due cards into learning and reviews', () => {
    const notes = [1, 2, 3, 4].map((i) => ({ ...omniNote(), id: `n${i}` }));
    const cards = notes.flatMap((n) => makeCards(n, NOW));
    const now = new Date(2026, 10, 12, 12);
    cards[0] = withSched(cards[0], { state: 2, due: new Date(2026, 10, 1).toISOString() });
    cards[1] = withSched(cards[1], { state: 1, due: new Date(2026, 10, 12, 11).toISOString() });
    cards[2] = withSched(cards[2], { state: 3, due: new Date(2026, 10, 12, 11, 30).toISOString() });
    const q = oneDeck(cards, { dayStartsAtHour: H, now });
    expect(dueCounts(q)).toEqual({ learning: 2, reviews: 1 });
    expect(q.fresh).toHaveLength(1);
    // Each card is in the count dueCounts and queue.fresh put it in.
    expect(cards.slice(0, 4).map(countKind)).toEqual(['due', 'again', 'again', 'new']);
  });
  it('says when the next learning card comes due', () => {
    const [base] = makeCards(omniNote(), NOW);
    const at = new Date(2026, 10, 11, 13, 0);
    expect(nextLearningDue([base], { dayStartsAtHour: H, now: NOW })).toBeUndefined();
    expect(nextLearningDue([withSched(base, { state: 1, due: at.toISOString() })], { dayStartsAtHour: H, now: NOW })).toEqual(at);
  });
  it('waits for a card being previewed, which comes back when its preview time comes', () => {
    const [base] = makeCards(omniNote(), NOW);
    const at = new Date(NOW.getTime() + 60_000);
    const previewing = { ...withSched(base, { state: 2, due: new Date(2026, 10, 20, 9).toISOString() }), filteredDeck: 'Preview', previewDue: at.toISOString() };
    expect(nextLearningDue([previewing], { dayStartsAtHour: H, now: NOW })).toEqual(at);
  });
  it("doesn't wait for a day-long learning step, which comes back on its own day", () => {
    const [base] = makeCards(omniNote(), NOW);
    // Answered this morning onto a one-day step: due tomorrow, Anki's queue 3.
    const interday = withSched(base, {
      state: 1, lastReview: new Date(2026, 10, 11, 9, 0).toISOString(), due: new Date(2026, 10, 12, 9, 0).toISOString(),
    });
    expect(nextLearningDue([interday], { dayStartsAtHour: H, now: NOW })).toBeUndefined();
    // One already due today but held back by the review limit doesn't leave the screen waiting either.
    const dueToday = withSched(base, {
      state: 1, lastReview: new Date(2026, 10, 10, 9, 0).toISOString(), due: new Date(2026, 10, 11, 9, 0).toISOString(),
    });
    expect(nextLearningDue([dueToday], { dayStartsAtHour: H, now: NOW })).toBeUndefined();
    // A step that runs past the day's end with no last answer recorded (imported) isn't waited for either.
    expect(nextLearningDue([withSched(base, { state: 1, due: new Date(2026, 10, 12, 5, 0).toISOString() })], { dayStartsAtHour: H, now: NOW })).toBeUndefined();
  });
});

describe('buried cards', () => {
  // NOW is 2026-11-11 12:00; that study day began at 4 AM.
  const today = new Date(2026, 10, 11, 9, 0).toISOString();
  const yesterday = new Date(2026, 10, 10, 22, 0).toISOString();

  it('holds back a card Anki buried today, and studies one buried on an earlier day', () => {
    const [base] = makeCards(omniNote(), NOW);
    const due = withSched(base, { state: 2, due: NOW.toISOString() });
    expect(isBuried({ ...due, buriedAt: today }, NOW, H)).toBe(true);
    expect(oneDeck([{ ...due, buriedAt: today }], { dayStartsAtHour: H, now: NOW }).due).toHaveLength(0);
    expect(oneDeck([{ ...base, buriedAt: today }], { dayStartsAtHour: H, now: NOW }).fresh).toHaveLength(0);
    expect(oneDeck([{ ...due, buriedAt: yesterday }], { dayStartsAtHour: H, now: NOW }).due).toHaveLength(1);
    // Buried at 1 AM belongs to the study day before, as Anki's day starts at 4.
    expect(isBuried({ ...due, buriedAt: new Date(2026, 10, 11, 1, 0).toISOString() }, NOW, H)).toBe(false);
  });

  it("doesn't wait for a buried learning card", () => {
    const [base] = makeCards(omniNote(), NOW);
    const learning = withSched(base, { state: 1, due: new Date(2026, 10, 11, 13, 0).toISOString() });
    expect(nextLearningDue([{ ...learning, buriedAt: today }], { dayStartsAtHour: H, now: NOW })).toBeUndefined();
  });
});

describe('burying siblings', () => {
  const all = { new: true, reviews: true, interdayLearning: true };
  const [base] = makeCards(omniNote(), NOW);
  const sib = (id: string, over: Partial<Card['sched']>, more: Partial<Card> = {}): Card => ({ ...withSched(base, over), id, ...more });
  const answered = sib('a', { state: 2, due: NOW.toISOString() });
  const at = (d: number, h: number) => new Date(2026, 10, d, h, 0).toISOString();
  const siblings = [
    sib('new', { state: 0 }),
    sib('reviewToday', { state: 2, due: at(11, 20) }),
    sib('reviewTomorrow', { state: 2, due: at(12, 9) }),
    // A learning step answered yesterday and due today: a day-long step. One due in ten minutes isn't.
    sib('interday', { state: 1, due: at(11, 9), lastReview: at(10, 9) }),
    sib('intraday', { state: 1, due: at(11, 12), lastReview: at(11, 11) }),
    sib('suspended', { state: 0 }, { suspended: true }),
    sib('otherNote', { state: 0 }, { noteId: 'elsewhere' }),
  ];
  const ids = (bury: Parameters<typeof siblingsToBury>[2]) =>
    siblingsToBury(answered, [answered, ...siblings], bury, NOW, H).map((c) => c.id);

  it("buries what the preset says, as Anki does: new, due reviews, and day-long learning steps", () => {
    expect(ids(all)).toEqual(['new', 'reviewToday', 'interday']);
    expect(ids({ new: true, reviews: false, interdayLearning: false })).toEqual(['new']);
    expect(ids({ new: false, reviews: true, interdayLearning: false })).toEqual(['reviewToday']);
  });

  it('buries nothing for a deck with no preset, or one burying nothing', () => {
    expect(ids(undefined)).toEqual([]);
    expect(ids({ new: false, reviews: false, interdayLearning: false })).toEqual([]);
  });

  it('leaves a sibling already buried today alone', () => {
    const already = sib('new', { state: 0 }, { buriedAt: at(11, 9) });
    expect(siblingsToBury(answered, [answered, already], all, NOW, H)).toEqual([]);
  });
});

describe("today's counts", () => {
  const note = omniNote();
  const deck = note.deck;
  const counts = (input: Partial<Parameters<typeof studiedToday>[0]>) =>
    studiedToday({ notes: [note], cards: [], reviews: [], revlog: [], now: NOW, dayStartsAtHour: H, ankiCounters: undefined, ...input });

  it("counts a Franki-only card's first answer as introduced, and answers in Review as reviews", () => {
    const [card] = makeCards(note, NOW);
    const learned = review(review(card.sched, 3, NOW).sched, 3, NOW).sched; // now in Review
    const reviews = [
      { cardId: card.id, ...review(card.sched, 3, NOW).log },
      { cardId: card.id, ...review(learned, 3, NOW).log },
      { cardId: card.id, ...review(learned, 1, NOW).log },
    ];
    expect(counts({ cards: [card], reviews }).get(deck)).toEqual({ introduced: 1, reviewed: 2 });
  });

  it('names the cards first answered today, once each, and not ones answered only on an earlier day', () => {
    const [card] = makeCards(note, NOW);
    const [other] = makeCards({ ...note, id: 'other-note' }, NOW);
    const learned = review(card.sched, 3, NOW).sched;
    const yesterday = new Date(NOW.getTime() - 86400000);
    const reviews = [
      { cardId: card.id, ...review(card.sched, 3, NOW).log },
      { cardId: card.id, ...review(learned, 3, NOW).log },
      { cardId: other.id, ...review(other.sched, 3, yesterday).log },
    ];
    expect([...introducedTodayCards({ cards: [card, other], reviews, revlog: [], now: NOW, dayStartsAtHour: H })]).toEqual([card.id]);
  });

  it('counts an answer in the session as a reload will: not a preview, or a review answered before its day', () => {
    const [base] = makeCards(note, NOW);
    const reviewDue = (d: Date): Card => ({ ...base, sched: { ...base.sched, state: 2, due: d.toISOString() } });
    expect(answerCounts(base, NOW, H, false)).toBe('new');
    expect(answerCounts(base, NOW, H, true)).toBeNull();
    expect(answerCounts(reviewDue(new Date(2026, 10, 11, 20)), NOW, H, false)).toBe('review'); // due later today
    expect(answerCounts(reviewDue(new Date(2026, 10, 14, 9)), NOW, H, false)).toBeNull(); // review ahead
    expect(answerCounts(reviewDue(new Date(2026, 10, 12, 2)), NOW, H, false)).toBe('review'); // 2 AM: still today's
  });

  it("counts a skill card's first answer as introduced and uses no room for its reviews, as a session does", () => {
    const skill = { ...note, id: 'skill-note', tags: ['skill'] };
    const [word] = makeCards(note, NOW);
    const [practice] = makeCards(skill, NOW);
    const reviews = [word, practice].map((c) => ({ cardId: c.id, ...review(c.sched, 3, NOW).log }));
    expect(counts({ notes: [note, skill], cards: [word, practice], reviews }).get(deck)).toEqual({ introduced: 2, reviewed: 0 });
    expect(answerCounts(practice, NOW, H, false, true)).toBe('new');
    expect(answerCounts({ ...practice, sched: { ...practice.sched, state: 2, due: NOW.toISOString() } }, NOW, H, false, true)).toBeNull();
  });

  it('counts a card reset to new and studied again the same day as introduced twice, as Anki does', () => {
    const [base] = makeCards(note, NOW);
    const card = { ...base, ankiId: '100' };
    const at = (h: number) => new Date(2026, 10, 11, h, 0).getTime();
    const revlog = [
      { id: at(8), cid: 100, ease: 3, lastIvl: 0, time: 5000, type: 0 },
      { id: at(9), cid: 100, ease: 0, lastIvl: 0, time: 0, type: 4 }, // Forget
      { id: at(10), cid: 100, ease: 3, lastIvl: 0, time: 5000, type: 0 },
    ];
    expect(counts({ cards: [card], revlog }).get(deck)).toEqual({ introduced: 2, reviewed: 0 });
  });

  it("counts an answer against the deck it was given in, though the card has moved since", () => {
    const [base] = makeCards(note, NOW);
    const moved = { ...base, ankiId: '100', deck: 'Elsewhere' };
    const at = new Date(2026, 10, 11, 9, 0);
    const revlog = [{ id: at.getTime(), cid: 100, ease: 3, lastIvl: 12, time: 3000, type: 1 }];
    const reviews = [{ cardId: moved.id, ...review({ ...base.sched, state: 2 }, 3, at).log, deck }];
    const c = counts({ cards: [moved], revlog, reviews });
    expect(c.get(deck)).toEqual({ introduced: 0, reviewed: 1 });
    expect(c.get('Elsewhere')).toBeUndefined();
  });

  it('counts a 1 AM session against the study day before it', () => {
    const [card] = makeCards(note, NOW);
    const reviews = [{ cardId: card.id, ...review(card.sched, 3, new Date(2026, 10, 12, 1, 0)).log }];
    expect(counts({ cards: [card], reviews, now: new Date(2026, 10, 11, 20, 0) }).get(deck)?.introduced).toBe(1);
    expect(counts({ cards: [card], reviews, now: new Date(2026, 10, 12, 9, 0) }).get(deck)).toBeUndefined();
  });

  it("counts an Anki card's answers from Anki's review log, given here or on another device, once", () => {
    const [base] = makeCards(note, NOW);
    const fresh = { ...base, ankiId: '100' };
    const reviewing = { ...base, id: `${base.id}-b`, ankiId: '101' };
    const at = (h: number) => new Date(2026, 10, 11, h, 0).getTime();
    const revlog = [
      // A new card's first answer (lastIvl 0), then its next learning step: one card introduced.
      { id: at(8), cid: 100, ease: 3, lastIvl: 0, time: 5000, type: 0 },
      { id: at(8) + 600_000, cid: 100, ease: 3, lastIvl: -600, time: 4000, type: 0 },
      // A review, and a preview in a filtered deck (type 3), which uses no limits, as in Anki.
      { id: at(9), cid: 101, ease: 3, lastIvl: 12, time: 3000, type: 1 },
      { id: at(10), cid: 101, ease: 1, lastIvl: 30, time: 3000, type: 3 },
      // An answer to a learning card on a day-long step (its last interval in days) counts as a review.
      { id: at(10) + 1, cid: 100, ease: 3, lastIvl: 1, time: 3000, type: 0 },
      // Yesterday's, and a manual reschedule (ease 0): neither counts.
      { id: new Date(2026, 10, 10, 20, 0).getTime(), cid: 101, ease: 3, lastIvl: 5, time: 3000, type: 1 },
      { id: at(11), cid: 101, ease: 0, lastIvl: 30, time: 0, type: 4 },
    ];
    // Franki's own answer to an Anki card is in the review log too (write-back), so its row in
    // Franki's table isn't counted again.
    const reviews = [{ cardId: fresh.id, ...review(fresh.sched, 3, new Date(at(8))).log }];
    expect(counts({ cards: [fresh, reviewing], revlog, reviews }).get(deck)).toEqual({ introduced: 1, reviewed: 2 });
  });

  it('counts an answer given in a filtered deck there, after the card has gone home, as the session did', () => {
    const [base] = makeCards(note, NOW);
    const home = { ...base, ankiId: '100', sched: { ...base.sched, state: 2 } }; // back home: a review now
    const answeredAt = new Date(2026, 10, 11, 9, 0);
    // Franki's row for its answer to the Anki card says where it was given; the review log doesn't.
    const reviews = [{ cardId: home.id, ...review(base.sched, 3, answeredAt).log, state: 2, deck: 'Custom Study Session' }];
    const revlog = [
      { id: answeredAt.getTime(), cid: 100, ease: 3, lastIvl: 12, time: 3000, type: 1 },
      // Another device's answer to the same card, later: no row here, so counted where the card is.
      { id: answeredAt.getTime() + 3_600_000, cid: 100, ease: 3, lastIvl: 12, time: 3000, type: 1 },
    ];
    const c = counts({ cards: [home], revlog, reviews });
    expect(c.get('Custom Study Session')).toEqual({ introduced: 0, reviewed: 1 });
    expect(c.get(deck)).toEqual({ introduced: 0, reviewed: 1 });
    // A Franki-only card's own row carries it too.
    const own = { ...base, id: `${base.id}-own` };
    expect(counts({ cards: [own], reviews: [{ cardId: own.id, ...review(base.sched, 3, answeredAt).log, state: 2, deck: 'F' }] }).get('F'))
      .toEqual({ introduced: 0, reviewed: 1 });
  });

  it("counts a Franki-only card's answer on a day-long learning step as a review, as the session did", () => {
    const [card] = makeCards(note, NOW);
    const reviews = [
      { cardId: card.id, ...review(card.sched, 3, NOW).log, state: 1, interday: true },
      { cardId: card.id, ...review(card.sched, 3, NOW).log, state: 1 }, // a step within the day: no limit
    ];
    expect(counts({ cards: [card], reviews }).get(deck)).toEqual({ introduced: 0, reviewed: 1 });
  });
});

describe("today's counts from Anki's own counters", () => {
  const n = (id: string, deck: string, tags: string[] = []) => ({ ...omniNote(), id, deck, tags });
  it("counts each deck's own answers from Anki's counts, so one given in a filtered deck isn't the home deck's", () => {
    const notes = [n('a', 'Polski'), n('b', 'Polski::Verbs')];
    const cards = notes.map((x) => ({ ...makeCards(x, NOW)[0], ankiId: x.id === 'a' ? '1' : '2' }));
    // Anki counts a deck's subdecks in; Custom Study Session holds what was studied on the desktop there.
    const ankiCounters = [
      { deck: 'Polski', introduced: 3, reviewed: 10 },
      { deck: 'Polski::Verbs', introduced: 1, reviewed: 4 },
      { deck: 'Custom Study Session', introduced: 0, reviewed: 25 },
    ];
    const out = studiedToday({ notes, cards, reviews: [], revlog: [], now: NOW, dayStartsAtHour: H, ankiCounters });
    expect(out.get('Polski')).toEqual({ introduced: 2, reviewed: 6 });
    expect(out.get('Polski::Verbs')).toEqual({ introduced: 1, reviewed: 4 });
    expect(out.get('Custom Study Session')).toEqual({ introduced: 0, reviewed: 25 });
  });

  it("counts an answer the collection never got (its write failed or is still owed) from Franki's own row", () => {
    const note = n('a', 'Polski');
    const card = { ...makeCards(note, NOW)[0], ankiId: '1' };
    const reviews = [{ cardId: card.id, ...review(card.sched, 3, NOW).log, state: 0 }];
    // Anki's counts don't have it: it isn't in the review log either.
    const out = studiedToday({ notes: [note], cards: [card], reviews, revlog: [], now: NOW, dayStartsAtHour: H, ankiCounters: [{ deck: 'Polski', introduced: 0, reviewed: 0 }] });
    expect(out.get('Polski')).toEqual({ introduced: 1, reviewed: 0 });
    // Once written, the review log and Anki's counts have it, and it's counted once.
    const revlog = [{ id: Date.parse(reviews[0].reviewedAt), cid: 1, ease: 3, lastIvl: 0, time: 0, type: 0 }];
    const written = studiedToday({ notes: [note], cards: [card], reviews, revlog, now: NOW, dayStartsAtHour: H, ankiCounters: [{ deck: 'Polski', introduced: 1, reviewed: 0 }] });
    expect(written.get('Polski')).toEqual({ introduced: 1, reviewed: 0 });
  });
});

describe('countsAfterAnswer', () => {
  const [a, b, c] = [1, 2, 3].map((i) => makeCards({ ...omniNote(), id: `n${i}` }, NOW)[0]);
  const learning = (card: Card, minutes: number): Card => withSched(card, { state: 1, due: new Date(NOW.getTime() + minutes * 60000).toISOString() });

  it('adds a missed card to the learning count at once, and takes a new card out of the new count', () => {
    const queue = { due: [] as Card[], fresh: [a, b] };
    const out = countsAfterAnswer(queue, a, learning(a, 1), [], NOW, 20);
    expect(dueCounts(out)).toEqual({ learning: 1, reviews: 0 });
    expect(out.fresh.map((x) => x.id)).toEqual([b.id]);
  });

  it('does not count a step beyond the learn-ahead window, and drops a review that was answered', () => {
    const review2 = withSched(c, { state: 2 });
    const out = countsAfterAnswer({ due: [review2], fresh: [] }, review2, learning(review2, 60), [], NOW, 20);
    expect(out.due).toEqual([]);
  });

  it('drops the siblings the answer buried, and keeps a card still on a step from counting twice', () => {
    const step = learning(a, 5);
    const out = countsAfterAnswer({ due: [step, b], fresh: [] }, step, learning(a, 10), [b], NOW, 20);
    expect(out.due.map((x) => x.id)).toEqual([a.id]);
  });
});
