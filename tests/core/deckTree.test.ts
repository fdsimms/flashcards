import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { DEFAULT_COLLECTION_SETTINGS } from '../../src/core/config';
import { deckLimits, deckLineage, deckListTotals, withWaniKaniRow, deckRows, deckTree, earlierDeckToStudy, isInDeck, isTierDeck, nextDeckToStudy, queueInput, sameShownRow, shownDeckRows, todayDeckRows, treeQueue, untiered, type TreeQueueInput } from '../../src/core/deckTree';
import { buildExport, type CollectionRows } from '../../src/anki/collection';
import { maintainedDecks } from '../../src/core/maintaining';
import { dueCounts, introducedTodayCards, studiedToday } from '../../src/core/queue';
import type { RevlogRow } from '../../src/core/stats';
import type { Card } from '../../src/core/types';
import { importAnkiJson } from '../../src/import/ankiJson';
import queueVectors from '../fixtures/anki/queue-vectors.json';
import { releasedReverseCards, type Boosts } from '../../src/core/priority';
import { NOW, omniNote } from '../support/fixtures';

const H = 4;
let n = 0;
// Card ids sort as text (order.ts `byCardId`), so they're padded: n100 would otherwise come before n98,
// and which test runs first (CI shuffles them) would change which card a test's queue takes.
const nextId = () => `n${String(n++).padStart(6, '0')}`;
function newCards(count: number): Card[] {
  return Array.from({ length: count }, () => makeCards({ ...omniNote(), id: nextId() }, NOW)[0]);
}
function reviewCards(count: number, day: number): Card[] {
  return newCards(count).map((c) => ({ ...c, sched: { ...c.sched, state: 2, due: new Date(2026, 10, day, 12).toISOString() } }));
}
function input(cardsByDeck: Record<string, Card[]>, limits: Record<string, { newPerDay: number; reviewsPerDay: number }> = {}, studied: TreeQueueInput['studiedByDeck'] = new Map(), gates: Record<string, number> = {}): TreeQueueInput {
  return {
    gateFor: (d) => gates[d],
    skillCards: new Set(),
    cardsByDeck: new Map(Object.entries(cardsByDeck)),
    limitsFor: (d) => limits[d] ?? { newPerDay: 20, reviewsPerDay: 200 },
    studiedByDeck: studied,
    dayStartsAtHour: H,
    now: NOW,
  };
}

describe('deck paths', () => {
  it('splits lineage and tells a subdeck from a deck that shares a prefix', () => {
    expect(deckLineage('A::B::C')).toEqual(['A', 'A::B', 'A::B::C']);
    expect(isInDeck('Polski::Odmiana', 'Polski')).toBe(true);
    expect(isInDeck('Polski Extra', 'Polski')).toBe(false);
  });
  it('lists parents before children, including parents with no cards of their own', () => {
    expect(deckTree(['Languages::Thai', 'Languages::Polski::Odmiana', 'Trivia']).map((d) => [d.deck, d.name, d.depth])).toEqual([
      ['Languages', 'Languages', 0],
      ['Languages::Polski', 'Polski', 1],
      ['Languages::Polski::Odmiana', 'Odmiana', 2],
      ['Languages::Thai', 'Thai', 1],
      ['Trivia', 'Trivia', 0],
    ]);
  });
  it('puts decks dragged into place first among their siblings, the rest by name after them', () => {
    const position = new Map([['Trivia', 0], ['Languages::Thai', 0], ['Languages', 1]]);
    expect(deckTree(['Languages::Polski', 'Languages::Thai', 'Trivia', 'Art'], (d) => position.get(d)).map((d) => d.deck)).toEqual([
      'Trivia', 'Languages', 'Languages::Thai', 'Languages::Polski', 'Art',
    ]);
  });
  it('takes limits from deck settings, else the defaults', () => {
    const defaults = { newPerDay: 20, reviewsPerDay: 200 };
    expect(deckLimits(undefined, defaults)).toEqual(defaults);
    expect(deckLimits({ weights: [], desiredRetention: 0.9, maxInterval: 1, newPerDay: 1 }, defaults)).toEqual({ newPerDay: 1, reviewsPerDay: 200 });
  });
});

describe('treeQueue', () => {
  it('studies one subdeck at a time, in name order, with missed cards free of the batching', () => {
    const thai = reviewCards(2, 10);
    const polski = reviewCards(2, 10);
    const missed = newCards(1).map((c) => ({ ...c, sched: { ...c.sched, state: 3, reps: 2, due: new Date(2026, 10, 11, 11).toISOString() } }));
    const q = treeQueue('Languages', { ...input({ 'Languages::Thai': [thai[0], missed[0], thai[1]], 'Languages::Polski': polski, 'Languages::Thai::Extra': newCards(1) }), batchBySubdeck: true });
    const ids = q.order.map((c) => c.id);
    expect(ids[0]).toBe(missed[0].id);
    const decks = q.main.map((c) => (polski.some((p) => p.id === c.id) ? 'Polski' : 'Thai'));
    expect(decks).toEqual(['Polski', 'Polski', 'Thai', 'Thai', 'Thai']);
  });
  it('studies a parent with its subdecks, each subdeck within its own new-card limit', () => {
    const q = treeQueue('Polski', input(
      { Polski: newCards(3), 'Polski::Odmiana': newCards(3) },
      { Polski: { newPerDay: 10, reviewsPerDay: 200 }, 'Polski::Odmiana': { newPerDay: 1, reviewsPerDay: 200 } },
    ));
    expect(q.fresh).toHaveLength(4);
  });
  it("applies the parent's limit over everything under it", () => {
    const q = treeQueue('Polski', input(
      { Polski: newCards(3), 'Polski::Odmiana': newCards(3) },
      { Polski: { newPerDay: 2, reviewsPerDay: 200 } },
    ));
    expect(q.fresh).toHaveLength(2);
  });
  it("counts a subdeck's answers today against its parent's limits, new ones against the review limit too", () => {
    const studied = new Map([['Polski::Odmiana', { introduced: 1, reviewed: 2 }]]);
    const build = (newCardsIgnoreReviewLimit: boolean) => treeQueue('Polski', {
      ...input({ Polski: newCards(3), 'Polski::Odmiana': reviewCards(3, 10) }, { Polski: { newPerDay: 2, reviewsPerDay: 3 } }, studied),
      newCardsIgnoreReviewLimit,
    });
    // As in Anki: 3 reviews less 2 reviewed and 1 new card studied leaves no review room, which caps new cards too.
    expect(build(false).due).toHaveLength(0);
    expect(build(false).fresh).toHaveLength(0);
    // With "new cards ignore review limit": 1 review left, and 1 new.
    expect(build(true).due).toHaveLength(1);
    expect(build(true).fresh).toHaveLength(1);
  });
  it('mixes due cards from every subdeck, most overdue first', () => {
    const early = reviewCards(1, 1);
    const late = reviewCards(1, 5);
    const q = treeQueue('A', input({ 'A::x': late, 'A::y': early }));
    expect(q.due.map((c) => c.id)).toEqual([early[0].id, late[0].id]);
  });
});

describe('treeQueue limits and learn-ahead', () => {
  it('stops reviews at the day\'s limit, most overdue first, and never limits learning cards', () => {
    const reviews = [1, 2, 3].flatMap((d) => reviewCards(1, d));
    const [learning] = newCards(1).map((c) => ({ ...c, sched: { ...c.sched, state: 1, due: NOW.toISOString() } }));
    const q = treeQueue('D', input(
      { D: [...reviews, learning] },
      { D: { newPerDay: 0, reviewsPerDay: 3 } },
      new Map([['D', { introduced: 0, reviewed: 1 }]]),
    ));
    // A learning card due now comes first, as in Anki; it uses none of the review limit.
    expect(q.due.map((c) => c.id)).toEqual([learning.id, reviews[0].id, reviews[1].id]);
  });
  it('shows a learning card up to the learn-ahead limit early, once nothing else is left', () => {
    const soon = newCards(1).map((c) => ({ ...c, sched: { ...c.sched, state: 1, due: new Date(2026, 10, 11, 12, 5).toISOString() } }));
    const later = newCards(1).map((c) => ({ ...c, sched: { ...c.sched, state: 3, due: new Date(2026, 10, 11, 12, 30).toISOString() } }));
    expect(treeQueue('D', input({ D: [...soon, ...later] })).due).toHaveLength(0);
    expect(treeQueue('D', { ...input({ 'D::x': [...soon, ...later] }), learnAheadMinutes: 20 }).due.map((c) => c.id)).toEqual([soon[0].id]);
  });
  it("doesn't learn ahead to a card Anki buried today", () => {
    const soon = newCards(1).map((c) => ({
      ...c, buriedAt: new Date(2026, 10, 11, 9, 0).toISOString(), sched: { ...c.sched, state: 1, due: new Date(2026, 10, 11, 12, 5).toISOString() },
    }));
    expect(treeQueue('D', { ...input({ D: soon }), learnAheadMinutes: 20 }).due).toHaveLength(0);
  });
  it('does not learn ahead while new cards are still waiting', () => {
    const soon = newCards(1).map((c) => ({ ...c, sched: { ...c.sched, state: 1, due: new Date(2026, 10, 11, 12, 5).toISOString() } }));
    const fresh = newCards(1);
    const q = treeQueue('D', { ...input({ D: [...soon, ...fresh] }), learnAheadMinutes: 20 });
    // Counted, as Anki counts it, but shown only once the new card is done.
    expect(q.due).toHaveLength(1);
    expect(q.order.map((c) => c.id)).toEqual([fresh[0].id, soon[0].id]);
  });
});

/** Reviews scheduled under a week out: still in progress. */
function inProgress(count: number): Card[] {
  return newCards(count).map((c) => ({ ...c, sched: { ...c.sched, state: 2, scheduledDays: 3, due: new Date(2026, 11, 1).toISOString() } }));
}
/** Reviews scheduled a week or more out: past the gate. */
function guru(count: number): Card[] {
  return inProgress(count).map((c) => ({ ...c, sched: { ...c.sched, scheduledDays: 7 } }));
}

describe('progress gate', () => {
  const daily1 = { newPerDay: 1, reviewsPerDay: 200 };
  it('lets in new cards up to the cap less what is in progress', () => {
    const q = treeQueue('Thai', input({ Thai: [...inProgress(7), ...guru(50), ...newCards(10)] }, {}, new Map(), { Thai: 10 }));
    expect(q.fresh).toHaveLength(3);
  });
  it("never lets in more than the gated deck's own daily new limit, so turning a gate on doesn't release the whole cap", () => {
    const decks = { Thai: [...inProgress(10), ...newCards(200)] };
    expect(treeQueue('Thai', input(decks, { Thai: { newPerDay: 15, reviewsPerDay: 200 } }, new Map(), { Thai: 100 })).fresh).toHaveLength(15);
    expect(treeQueue('Thai', input(decks, { Thai: daily1 }, new Map(), { Thai: 10 + 3 })).fresh).toHaveLength(1);
  });
  it("counts new cards studied today against the gated deck's daily limit", () => {
    const studied = new Map([['Thai', { introduced: 4, reviewed: 4 }]]);
    const q = treeQueue('Thai', input({ Thai: newCards(10) }, { Thai: { newPerDay: 5, reviewsPerDay: 200 } }, studied, { Thai: 100 }));
    expect(q.fresh).toHaveLength(1);
  });
  it("uses a today-only limit on the gated deck from Custom Study, within the gate's room", () => {
    const params = { weights: [], desiredRetention: 0.9, maxInterval: 36500, newPerDay: 2, newLimitToday: { limit: 30, day: '2026-11-11' } };
    const cards = [...inProgress(5), ...newCards(40)];
    const notes = cards.map((c) => ({ id: c.noteId, deck: 'Thai', model: 'Basic', fields: { Front: c.noteId, Back: '' }, tags: [] }));
    const build = (cap: number) => queueInput({ cramNew: undefined, maintained: () => false, catchUpLimit: undefined, ownLimitsFor: () => undefined, drills: { perDay: () => Infinity, rank: () => 0 },
      notes, cards, params: new Map([['Thai', params]]), studied: new Map(), startedToday: new Set<string>(), gateFor: (d) => (d === 'Thai' ? cap : undefined),
      collection: { ...DEFAULT_COLLECTION_SETTINGS, dayStartsAtHour: H }, now: NOW,
    });
    expect(treeQueue('Thai', build(100)).fresh).toHaveLength(30);
    expect(treeQueue('Thai', build(25)).fresh).toHaveLength(20);
  });
  it('holds every new card back at the cap', () => {
    const q = treeQueue('Thai', input({ Thai: [...inProgress(10), ...newCards(5)] }, {}, new Map(), { Thai: 10 }));
    expect(q.fresh).toHaveLength(0);
  });
  it("counts the whole subtree, and lifts subdecks' daily limits under it", () => {
    const decks = { Polski: inProgress(2), 'Polski::Odmiana': [...inProgress(3), ...newCards(5)], 'Polski::Rekcja': newCards(5) };
    const limits = { 'Polski::Odmiana': daily1, 'Polski::Rekcja': daily1 };
    expect(treeQueue('Polski', input(decks, limits, new Map(), { Polski: 8 })).fresh).toHaveLength(3);
  });
  it("still applies a parent's gate when a subdeck is opened on its own", () => {
    const decks = { 'Polski::Odmiana': [...inProgress(6), ...newCards(5)], 'Polski::Rekcja': inProgress(3) };
    expect(treeQueue('Polski::Odmiana', input(decks, {}, new Map(), { Polski: 10 })).fresh).toHaveLength(1);
  });
  it("still applies a parent's gate, and that deck's daily new limit, when a subdeck is opened on its own", () => {
    const decks = { 'Polski::Odmiana': [...inProgress(6), ...newCards(10)], 'Polski::Rekcja': inProgress(3) };
    const limits = { Polski: { newPerDay: 2, reviewsPerDay: 200 } };
    expect(treeQueue('Polski::Odmiana', input(decks, limits, new Map(), { Polski: 100 })).fresh).toHaveLength(2);
    expect(deckRows(input(decks, limits, new Map(), { Polski: 100 })).map((r) => [r.deck, r.fresh])).toEqual([
      ['Polski', 2], ['Polski::Odmiana', 2], ['Polski::Rekcja', 0],
    ]);
  });
  it('shows the count against the cap on a gated deck row', () => {
    const rows = deckRows(input({ Thai: [...inProgress(4), ...newCards(1)] }, {}, new Map(), { Thai: 10 }));
    expect(rows[0].gate).toEqual({ inProgress: 4, cap: 10 });
  });
});

describe('skill cards', () => {
  const asSkill = (cards: Card[]) => new Set(cards.map((c) => c.id));
  const withSkills = (cards: Card[], skills: Card[], limits = { newPerDay: 5, reviewsPerDay: 200 }, gate?: number) => ({
    ...input({ Thai: [...cards, ...skills] }, { Thai: limits }, new Map(), gate === undefined ? {} : { Thai: gate }),
    skillCards: asSkill(skills),
  });

  it("share the daily new limit with words, and can't pass a parent deck's through a subdeck", () => {
    const words = newCards(10);
    const skills = newCards(30);
    expect(treeQueue('Thai', withSkills(words, skills)).fresh).toHaveLength(5);
    const base = withSkills([], []);
    const q = (studied: Map<string, { introduced: number; reviewed: number }>) => treeQueue('Thai', {
      ...base, cardsByDeck: new Map([['Thai::Skills', skills]]), skillCards: asSkill(skills), studiedByDeck: studied,
      limitsFor: (d) => (d === 'Thai' ? { newPerDay: 5, reviewsPerDay: 200 } : { newPerDay: 20, reviewsPerDay: 200 }),
    });
    expect(q(new Map()).fresh).toHaveLength(5);
    expect(q(new Map([['Thai::Skills', { introduced: 3, reviewed: 0 }]])).fresh).toHaveLength(2);
  });

  it('have reviews offered with the review limit spent, using none of it; new ones wait like new words', () => {
    const skillReviews = reviewCards(3, 10);
    const q = treeQueue('Thai', withSkills(reviewCards(4, 10), [...skillReviews, ...newCards(3)], { newPerDay: 20, reviewsPerDay: 4 }));
    expect(q.due).toHaveLength(4 + 3);
    expect(q.fresh).toHaveLength(0);
  });

  it('are not counted as in progress by a progress gate, and new ones share its room', () => {
    const skills = inProgress(6);
    const words = [...inProgress(2), ...newCards(5)];
    const q = treeQueue('Thai', withSkills(words, [...skills, ...newCards(4)], { newPerDay: 20, reviewsPerDay: 200 }, 3));
    // The gate is 3 and 2 words are in progress, so one new word; the 6 skill cards in progress don't count.
    expect(q.fresh.filter((c) => !asSkill(skills).has(c.id) && c.sched.state === 0 && words.includes(c))).toHaveLength(1);
    expect(q.fresh.filter((c) => c.sched.state === 0)).toHaveLength(1);
  });

  it("don't count as unstudied words, which the deck list's runway reads", () => {
    const skills = newCards(8);
    const rows = deckRows(withSkills(newCards(3), skills));
    expect(rows.find((r) => r.deck === 'Thai')!.unstudied).toBe(3);
  });

  it("queueInput takes a deck's own limits when it has no preset, and the preset's over them", () => {
    const cards = newCards(30);
    const notes = cards.map((c) => ({ id: c.noteId, deck: 'Thai', model: '', fields: { Front: c.noteId, Back: '' }, tags: [] }));
    const base = { cramNew: undefined, maintained: () => false, catchUpLimit: undefined, drills: { perDay: () => Infinity, rank: () => 0 }, notes, cards, studied: new Map(), startedToday: new Set<string>(), collection: { ...DEFAULT_COLLECTION_SETTINGS, dayStartsAtHour: H }, now: NOW };
    const own = (d: string) => (d === 'Thai' ? { newPerDay: 5 } : undefined);
    expect(treeQueue('Thai', queueInput({ ...base, params: new Map(), ownLimitsFor: own })).fresh).toHaveLength(5);
    expect(deckRows(queueInput({ ...base, params: new Map(), ownLimitsFor: own })).find((r) => r.deck === 'Thai')!.newPerDay).toBe(5);
    expect(treeQueue('Thai', queueInput({ ...base, params: new Map(), ownLimitsFor: () => undefined })).fresh).toHaveLength(20);
    const preset = new Map([['Thai', { weights: [], desiredRetention: 0.9, maxInterval: 36500, newPerDay: 8 }]]);
    expect(treeQueue('Thai', queueInput({ ...base, params: preset, ownLimitsFor: own })).fresh).toHaveLength(8);
  });

  it('queueInput marks the cards of notes tagged skill', () => {
    const cards = newCards(4);
    const notes = cards.map((c, i) => ({ id: c.noteId, deck: 'Thai', model: 'Basic', fields: { Front: c.noteId, Back: '' }, tags: i < 3 ? ['skill', 'skill::drill::time-hours'] : [] }));
    const built = queueInput({ cramNew: undefined, maintained: () => false, catchUpLimit: undefined, ownLimitsFor: () => undefined, drills: { perDay: () => Infinity, rank: () => 0 }, notes, cards, params: new Map(), studied: new Map(), startedToday: new Set<string>(), collection: { ...DEFAULT_COLLECTION_SETTINGS, dayStartsAtHour: H }, now: NOW });
    expect(built.skillCards.size).toBe(3);
  });

  it('queueInput reads notes given as a one-shot iterator as it reads an array', () => {
    // Review passes its Map's `values()`: every read after the first used to find no notes at all.
    const cards = newCards(4);
    const notes = cards.map((c, i) => ({ id: c.noteId, deck: 'Thai', model: 'Basic', fields: { Front: c.noteId, Back: '' }, tags: i < 3 ? ['skill'] : [] }));
    const base = { cramNew: undefined, maintained: () => false, catchUpLimit: undefined, ownLimitsFor: () => undefined, drills: { perDay: () => Infinity, rank: () => 0 }, cards, params: new Map(), studied: new Map(), startedToday: new Set<string>(), collection: { ...DEFAULT_COLLECTION_SETTINGS, dayStartsAtHour: H }, now: NOW };
    const fromIterator = queueInput({ ...base, notes: new Map(notes.map((n) => [n.id, n])).values() });
    expect(fromIterator.skillCards).toEqual(queueInput({ ...base, notes }).skillCards);
    expect(fromIterator.skillCards.size).toBe(3);
  });
});

describe('deckRows', () => {
  it('gives every deck, nested, with what studying it would show', () => {
    const rows = deckRows(input({ 'Languages::Thai': newCards(2), 'Languages::Polski': reviewCards(1, 10) }));
    expect(rows.map((r) => [r.deck, r.due, r.fresh, r.total])).toEqual([
      ['Languages', 1, 2, 3],
      ['Languages::Polski', 1, 0, 1],
      ['Languages::Thai', 0, 2, 2],
    ]);
  });
  it('counts every unstudied, unsuspended card, whatever the daily limit lets through', () => {
    const cards = [...newCards(3), ...reviewCards(2, 10), { ...newCards(1)[0], id: 'sus', noteId: 'sus', suspended: true }];
    const rows = deckRows(input({ 'Languages::Thai': cards }));
    expect(rows.map((r) => [r.deck, r.unstudied])).toEqual([
      ['Languages', 3],
      ['Languages::Thai', 3],
    ]);
  });
  it('says no more new cards a day than the subdecks holding them allow between them', () => {
    const limit = (newPerDay: number) => ({ newPerDay, reviewsPerDay: 200 });
    const limits = { Thai: limit(148), 'Thai::Tier 1': limit(10), 'Thai::Tier 2': limit(10) };
    const perDay = (decks: Record<string, Card[]>) => {
      const base = input(decks, limits);
      return deckRows({ ...base, newPerDayFor: (d) => base.limitsFor(d).newPerDay }).find((r) => r.deck === 'Thai')!.newPerDay;
    };
    expect(perDay({ 'Thai::Tier 1': newCards(40), 'Thai::Tier 2': newCards(40) })).toBe(20);
    // A card or two in the deck itself adds only itself, not the deck's whole limit.
    expect(perDay({ Thai: newCards(2), 'Thai::Tier 1': newCards(40), 'Thai::Tier 2': newCards(40) })).toBe(22);
    // With nothing new left anywhere under it, the deck's own limit stands.
    expect(perDay({ 'Thai::Tier 1': reviewCards(3, 10) })).toBe(148);
  });
  it("leaves a new card that's held back out of the unstudied count: it can't come up yet", () => {
    const cards = newCards(5);
    const rows = deckRows({ ...input({ Thai: cards }), held: new Set([cards[0].id, cards[1].id]) });
    expect(rows[0].unstudied).toBe(3);
  });
  it("counts the words nothing is started of, without a started word's other cards or the skills' own words", () => {
    const met = makeCards({ ...omniNote({ GenerateReverse: 'y' }), id: 'met' }, NOW).map((c) => (c.kind === 'forward' ? { ...c, sched: { ...c.sched, state: 2, due: new Date(2026, 10, 30, 12).toISOString() } } : c));
    const fresh = makeCards({ ...omniNote({ GenerateReverse: 'y' }), id: 'fresh' }, NOW);
    const number = newCards(1);
    const rows = deckRows({ ...input({ 'Polski::Tier 1': [...met, ...fresh], 'Polski::Skills': number }), skillWords: new Set([number[0].noteId]) });
    expect(rows.map((r) => [r.deck, r.unstudied, r.unstarted])).toEqual([['Polski', 4, 1], ['Polski::Skills', 1, 0]]);
  });
  it("counts how many of today's new cards are the course's words", () => {
    const cards = newCards(8);
    const boostFor = (root: string) => (root === 'Polski' ? { course: new Set(cards.slice(5).map((c) => c.noteId)) } : undefined);
    const rows = deckRows({ ...input({ Polski: cards, Thai: newCards(2) }, { Polski: { newPerDay: 4, reviewsPerDay: 200 } }), boostFor });
    expect(rows.map((r) => [r.deck, r.fresh, r.fromCourse])).toEqual([['Polski', 4, 3], ['Thai', 2, 0]]);
  });
  it("gives each deck its own daily new limit: its preset's, else its parent's, else the default, never today's", () => {
    const params = new Map([['Languages', { newPerDay: 15, newLimitToday: { limit: 40, day: '2026-11-11' } }], ['Languages::Polski', { newPerDay: 8 }]]);
    const rows = deckRows({ ...input({ 'Languages::Thai': newCards(1), 'Languages::Polski': newCards(1), Trivia: newCards(1) }), paramsFor: (d) => {
      for (let parts = d.split('::'); parts.length; parts = parts.slice(0, -1)) {
        const p = params.get(parts.join('::'));
        if (p) return p as never;
      }
      return undefined;
    } });
    expect(rows.map((r) => [r.deck, r.newPerDay])).toEqual([
      ['Languages', 15],
      ['Languages::Polski', 8],
      ['Languages::Thai', 15],
      ['Trivia', 20],
    ]);
  });
  it('lists a deck with no cards when asked to, in its place among the rest', () => {
    const rows = deckRows(input({ 'Languages::Thai': newCards(2) }), ['Languages::Polski', 'Empty']);
    expect(rows.map((r) => [r.deck, r.due, r.fresh, r.total])).toEqual([
      ['Empty', 0, 0, 0],
      ['Languages', 0, 2, 2],
      ['Languages::Polski', 0, 0, 0],
      ['Languages::Thai', 0, 2, 2],
    ]);
  });
});

describe('frequency tier subdecks', () => {
  const decks = {
    'Languages::Thai::Tier 1': [...reviewCards(2, 10), ...newCards(3)],
    'Languages::Thai::Tier 2': [...reviewCards(1, 10), ...newCards(2)],
    'Languages::Thai::Tier 3': newCards(1),
    'Languages::Polski': reviewCards(1, 10),
    'Languages::Polski::Odmiana': reviewCards(2, 10),
  };
  it('are not listed, and the deck above them counts their cards', () => {
    const rows = deckRows(input(decks));
    expect(rows.map((r) => [r.deck, r.due, r.fresh, r.total])).toEqual([
      ['Languages', 6, 6, 12],
      ['Languages::Polski', 3, 0, 3],
      ['Languages::Polski::Odmiana', 2, 0, 2],
      ['Languages::Thai', 3, 6, 9],
    ]);
  });
  it('leave the language with no subdecks to show or hide', () => {
    const shown = shownDeckRows(deckRows(input(decks)), new Set());
    expect(shown.find((r) => r.deck === 'Languages::Thai')?.hasSubdecks).toBe(false);
    expect(shown.find((r) => r.deck === 'Languages::Polski')?.hasSubdecks).toBe(true);
  });
  it('are studied with their parent, each card in the deck it is in', () => {
    expect(treeQueue('Languages::Thai', input(decks)).due).toHaveLength(3);
    expect(treeQueue('Languages::Thai', input(decks)).fresh).toHaveLength(6);
  });
  it('are recognized by name only below the top level', () => {
    expect(['Thai::Tier 1', 'A::B::Tier 12', 'Thai::Tier 2::Odmiana'].map(isTierDeck)).toEqual([true, true, true]);
    expect(['Tier 1', 'Thai::Tiers', 'Thai::Tier', 'Thai::My Tier 1', 'Thai::Tier 1b'].map(isTierDeck)).toEqual([false, false, false, false, false]);
  });
  it('show as the deck above them wherever a deck is named, and other decks as themselves', () => {
    expect(['Thai::Tier 2', 'Languages::Thai::Tier 1', 'Thai::Tier 1::Odmiana', 'Languages::Thai', 'Tier 1', 'Thai::Tiers'].map(untiered)).toEqual(['Thai', 'Languages::Thai', 'Thai', 'Languages::Thai', 'Tier 1', 'Thai::Tiers']);
  });
  it('are not listed even when they are empty decks Anki lists', () => {
    expect(deckRows(input({ 'Languages::Thai': newCards(1) }), ['Languages::Thai::Tier 1']).map((r) => r.deck)).toEqual(['Languages', 'Languages::Thai']);
  });
});

describe("Anki's v3 limits and gathering", () => {
  const day = (d: number, h = 9) => new Date(2026, 10, d, h).toISOString();
  /** A learning card on a day-long step: answered on the 10th, due on the 11th (NOW's day). */
  const interday = (count: number) => newCards(count).map((c) => ({ ...c, sched: { ...c.sched, state: 1, due: day(11), lastReview: day(10) } }));

  it('lets day-long learning cards use up the review limit, before reviews', () => {
    const learning = interday(3);
    const q = treeQueue('D', input({ D: [...learning, ...reviewCards(3, 10)] }, { D: { newPerDay: 0, reviewsPerDay: 2 } }));
    // Two of the three (the same day, so Anki's shuffle picks which), and no reviews.
    expect(q.due).toHaveLength(2);
    expect(q.due.every((c) => learning.some((l) => l.id === c.id))).toBe(true);
  });

  it("applies the parents' limits to a subdeck only with 'apply all parent limits' on", () => {
    const limits = { Polski: { newPerDay: 0, reviewsPerDay: 100 }, 'Polski::Odmiana': { newPerDay: 5, reviewsPerDay: 100 } };
    const cards = { 'Polski::Odmiana': newCards(3) };
    expect(treeQueue('Polski::Odmiana', input(cards, limits)).fresh).toHaveLength(3);
    expect(treeQueue('Polski::Odmiana', { ...input(cards, limits), applyAllParentLimits: true }).fresh).toHaveLength(0);
    expect(treeQueue('Polski', input(cards, limits)).fresh).toHaveLength(0);
  });

  it("uses a today-only limit on its own day, and the deck's usual limit on any other", () => {
    const params = { weights: [], desiredRetention: 0.9, maxInterval: 36500, newPerDay: 1, newLimitToday: { limit: 4, day: '2026-11-11' } };
    expect(deckLimits(params, { newPerDay: 20, reviewsPerDay: 200 }, '2026-11-11').newPerDay).toBe(4);
    expect(deckLimits(params, { newPerDay: 20, reviewsPerDay: 200 }, '2026-11-12').newPerDay).toBe(1);
  });

  it('studies a filtered deck without limits, and leaves its cards out of their home deck', () => {
    const borrowed = reviewCards(4, 10);
    const cards = { Cram: borrowed, Thai: reviewCards(1, 10) };
    const filtered = { weights: [], desiredRetention: 0.9, maxInterval: 36500, filtered: { reschedule: true } };
    const base = { ...input(cards, { Cram: { newPerDay: 0, reviewsPerDay: 0 } }), paramsFor: (d: string) => (d === 'Cram' ? filtered : undefined) };
    expect(treeQueue('Cram', base).due).toHaveLength(4);
    expect(treeQueue('Thai', base).due).toHaveLength(1);
  });

  it('shows a previewed card again when its delay is up, ahead of the rest of the preview deck', () => {
    const preview = { weights: [], desiredRetention: 0.9, maxInterval: 36500, filtered: { reschedule: false } };
    const [waiting, other] = reviewCards(2, 20).map((c, i) => ({ ...c, filteredDeck: 'Peek', filteredDue: -100000 + i }));
    const at = (m: number) => new Date(NOW.getTime() + m * 60000).toISOString();
    const q = (c: Card) => treeQueue('Peek', { ...input({ Peek: [c, other] }), paramsFor: () => preview });
    // Every card in a preview deck is a review, due now whatever its own due date.
    expect(q(waiting).order.map((c) => c.id)).toEqual([waiting.id, other.id]);
    expect(q({ ...waiting, previewDue: at(-1) }).order.map((c) => c.id)).toEqual([waiting.id, other.id]);
    expect(q({ ...waiting, previewDue: at(10) }).order.map((c) => c.id)).toEqual([other.id]);
  });

  it("doesn't offer a card again once Review ahead sent it home, whatever place its row still holds", () => {
    const [home] = reviewCards(1, 20).map((c) => ({ ...c, filteredDue: -100000 }));
    expect(treeQueue('D', input({ D: [home] })).due).toHaveLength(0);
    expect(treeQueue('D', input({ D: [{ ...home, filteredDeck: 'Cram' }] })).due).toHaveLength(1);
  });

  it("holds back a sibling of a card gathered before it, by the sibling's preset", () => {
    const [front] = newCards(1);
    const back = { ...front, id: `${front.noteId}:reverse`, kind: 'reverse' as const };
    const bury = { weights: [], desiredRetention: 0.9, maxInterval: 36500, bury: { new: true, reviews: true, interdayLearning: true } };
    const q = (params?: typeof bury) => treeQueue('D', { ...input({ D: [front, back] }), paramsFor: () => params });
    expect(q(bury).fresh.map((c) => c.id)).toEqual([front.id]);
    expect(q(undefined).fresh).toHaveLength(2);
  });

  it("doesn't let a sibling the limits leave out bury the other, as Anki checks the limit first", () => {
    const [front] = newCards(1);
    const back = { ...front, id: `${front.noteId}:reverse`, kind: 'reverse' as const };
    const [other] = newCards(1);
    const bury = { weights: [], desiredRetention: 0.9, maxInterval: 36500, bury: { new: true, reviews: true, interdayLearning: true } };
    // P::A has no new cards left today, so its card isn't gathered and buries nothing in P::B.
    const q = treeQueue('P', {
      ...input({ 'P::A': [front], 'P::B': [back, other] }, { 'P::A': { newPerDay: 0, reviewsPerDay: 200 } }),
      paramsFor: () => bury,
    });
    expect(q.fresh.map((c) => c.id).sort()).toEqual([back.id, other.id].sort());
  });
});

describe('collapsed decks on the deck list', () => {
  const rows = ['A', 'A::B', 'A::B::C', 'A::D', 'E'].map((deck) => ({ deck, name: deck.split('::').pop()!, depth: deck.split('::').length - 1 }));
  const shown = (collapsed: string[]) => shownDeckRows(rows, new Set(collapsed)).map((r) => `${r.deck}${r.hasSubdecks ? (r.collapsed ? '+' : '-') : ''}`);

  it('hides every deck under a collapsed one, and marks which decks have subdecks', () => {
    expect(shown([])).toEqual(['A-', 'A::B-', 'A::B::C', 'A::D', 'E']);
    expect(shown(['A::B'])).toEqual(['A-', 'A::B+', 'A::D', 'E']);
    expect(shown(['A'])).toEqual(['A+', 'E']);
    expect(shown(['A', 'A::B'])).toEqual(['A+', 'E']);
  });

  it("ignores a collapsed flag on a deck with no subdecks to hide", () => {
    expect(shown(['E', 'A::D'])).toEqual(['A-', 'A::B-', 'A::B::C', 'A::D', 'E']);
  });
});

describe('sameShownRow', () => {
  const rows = ['A', 'A::B', 'E'].map((deck) => ({ deck, name: deck, depth: 0, totals: { new: 1 } }));
  const find = (all: ReturnType<typeof shownDeckRows<(typeof rows)[number]>>, d: string) => all.find((r) => r.deck === d)!;

  it('says a row a collapse did not touch is the same, though it is a new object', () => {
    const before = shownDeckRows(rows, new Set());
    const after = shownDeckRows(rows, new Set(['A']));
    expect(find(after, 'E')).not.toBe(find(before, 'E'));
    expect(sameShownRow(find(before, 'E'), find(after, 'E'))).toBe(true);
  });

  it('says a row whose own collapse or counts changed is different', () => {
    const before = shownDeckRows(rows, new Set());
    expect(sameShownRow(find(before, 'A'), find(shownDeckRows(rows, new Set(['A'])), 'A'))).toBe(false);
    expect(sameShownRow(find(before, 'E'), { ...find(before, 'E'), totals: { new: 1 } })).toBe(false);
  });
});

describe('todayDeckRows', () => {
  const rows = (counts: Record<string, [number, number]>) => Object.entries(counts).map(([deck, [due, fresh]]) => ({ deck, name: deck.split('::').pop()!, depth: deck.split('::').length - 1, due, fresh }));
  const shown = (r: ReturnType<typeof rows>, collapsed: string[] = []) => todayDeckRows(r, new Set(collapsed)).map((x) => `${x.deck}${x.hasSubdecks ? (x.collapsed ? '+' : '-') : ''}`);

  it('keeps only the decks with something due or new, under their parents', () => {
    const r = rows({ Languages: [260, 1], 'Languages::Deutsch': [0, 0], 'Languages::Polski': [120, 0], 'Languages::Thai': [140, 1], Trivia: [0, 0] });
    expect(shown(r)).toEqual(['Languages-', 'Languages::Polski', 'Languages::Thai']);
  });

  it("keeps a parent whose own limit shows nothing while a subdeck has cards, so the subdeck isn't orphaned", () => {
    const r = rows({ A: [0, 0], 'A::B': [0, 0], 'A::B::C': [0, 3], D: [2, 0] });
    expect(shown(r)).toEqual(['A-', 'A::B-', 'A::B::C', 'D']);
  });

  it("drops the show/hide button of a deck whose subdecks have nothing, and keeps collapsed decks collapsed", () => {
    const r = rows({ A: [5, 0], 'A::B': [0, 0], E: [1, 0], 'E::F': [1, 0] });
    expect(shown(r, ['A', 'E'])).toEqual(['A', 'E+']);
  });

  it('is empty when nothing is due or new', () => {
    expect(shown(rows({ A: [0, 0], 'A::B': [0, 0] }))).toEqual([]);
  });

  it("doesn't keep a deck on the list for its Skills subdeck alone", () => {
    const r = rows({ Languages: [0, 0], 'Languages::Thai': [0, 0], 'Languages::Thai::Skills': [0, 20], Trivia: [2, 0] });
    expect(shown(r)).toEqual(['Trivia']);
  });

  it("doesn't show the Skills subdeck under a deck listed for its own cards", () => {
    const r = rows({ Languages: [3, 20], 'Languages::Thai': [3, 0], 'Languages::Thai::Skills': [0, 20] });
    expect(shown(r)).toEqual(['Languages-', 'Languages::Thai']);
  });
});

describe('deckListTotals', () => {
  it('sums the top-level decks, which already count their subdecks', () => {
    const rows = deckRows(input({
      'Languages::Thai': newCards(2),
      'Languages::Polski': reviewCards(3, 10),
      Trivia: newCards(4),
    }));
    // Languages' row is 3 due and 2 new, and its two subdeck rows repeat those: only top rows count.
    expect(deckListTotals(rows)).toEqual({ due: 3, fresh: 6 });
  });
  it('is zero for no decks', () => {
    expect(deckListTotals([])).toEqual({ due: 0, fresh: 0 });
  });
});

describe('held cards', () => {
  it('leaves held cards out of the deck list and the review queue alike', () => {
    const fresh = newCards(2);
    const due = reviewCards(1, 10);
    const held = { ...input({ 'Languages::Es': [...fresh, ...due] }), held: new Set([fresh[0].id, due[0].id]) };
    const q = treeQueue('Languages', held);
    expect([q.due, q.fresh]).toEqual([[], [fresh[1]]]);
    expect(deckRows(held).map((r) => [r.deck, r.due, r.fresh])).toEqual([
      ['Languages', 0, 1],
      ['Languages::Es', 0, 1],
    ]);
  });
});

describe('inheritedSetting', () => {
  it("takes the deck's own value, else the nearest ancestor's", async () => {
    const { inheritedSetting } = await import('../../src/core/deckTree');
    const all = new Map([['A', { offerSooner: false }], ['A::B', { offerSooner: true }]]);
    expect(inheritedSetting('A::B::C', all, 'offerSooner')).toBe(true);
    expect(inheritedSetting('A::D', all, 'offerSooner')).toBe(false);
    expect(inheritedSetting('E', all, 'offerSooner')).toBeUndefined();
  });
});

describe('the next deck to study', () => {
  const row = (deck: string, due: number, fresh = 0) => ({ deck, name: deck.split('::').pop()!, depth: deck.split('::').length - 1, due, fresh, total: due + fresh, unstudied: fresh });
  const rows = [row('A', 3), row('A::B', 3), row('C', 0), row('D', 0, 2), row('D::E', 0, 2), row('F', 4)];

  it('skips the deck\'s own subdecks and decks with nothing to study', () => {
    expect(nextDeckToStudy(rows, new Set(), 'A')).toBe('D');
    expect(nextDeckToStudy(rows, new Set(), 'A::B')).toBe('D');
  });

  it('steps into a subdeck when the deck above it is done', () => {
    expect(nextDeckToStudy(rows, new Set(), 'D')).toBe('F');
    expect(nextDeckToStudy([row('D', 0), row('D::E', 0, 2)], new Set(), 'D')).toBeUndefined();
  });

  it("doesn't offer a deck hidden under a collapsed one, or anything after the last deck", () => {
    expect(nextDeckToStudy(rows, new Set(['D']), 'A')).toBe('D');
    expect(nextDeckToStudy([row('A', 1), row('B', 0, 1), row('B::C', 0, 1)], new Set(['B']), 'A')).toBe('B');
    expect(nextDeckToStudy(rows, new Set(), 'F')).toBeUndefined();
    expect(nextDeckToStudy(rows, new Set(), 'Missing')).toBeUndefined();
  });
});

describe('the earlier deck to study', () => {
  const row = (deck: string, due: number, fresh = 0) => ({ deck, name: deck.split('::').pop()!, depth: deck.split('::').length - 1, due, fresh, total: due + fresh, unstudied: fresh });
  const rows = [row('A', 0), row('B', 2), row('B::C', 2), row('D', 0, 1), row('E', 0)];

  it('is the first deck from the top with something to study', () => {
    expect(earlierDeckToStudy(rows, new Set(), 'E')).toBe('B');
    expect(earlierDeckToStudy(rows, new Set(), 'D')).toBe('B');
  });

  it("skips the deck's parents and decks hidden under a collapsed one", () => {
    expect(earlierDeckToStudy(rows, new Set(), 'B::C')).toBeUndefined();
    expect(earlierDeckToStudy([row('A', 3), row('A::B', 3), row('C', 0)], new Set(), 'A::B')).toBeUndefined();
    expect(earlierDeckToStudy([row('A', 2), row('A::B', 2), row('C', 0)], new Set(['A']), 'C')).toBe('A');
  });

  it('is undefined when nothing above has cards or the deck is unknown', () => {
    expect(earlierDeckToStudy(rows, new Set(), 'A')).toBeUndefined();
    expect(earlierDeckToStudy(rows, new Set(), 'Missing')).toBeUndefined();
  });
});

describe('treeQueue, tagged cards first', () => {
  // Cards in position order; the last `tagged` of them are the boosted ones.
  const withBoost = (total: number, tagged: number, newPerDay: number, percent: number) => {
    const cards = newCards(total).map((c, i) => ({ ...c, position: i }));
    const boosted = new Set(cards.slice(total - tagged).map((c) => c.noteId));
    const q = treeQueue('Thai', {
      ...input({ Thai: cards }, { Thai: { newPerDay, reviewsPerDay: 200 } }),
      boostFor: () => ({ tagged: { noteIds: boosted, percent } }),
    });
    return { q, cards, boosted };
  };
  it('puts tagged new cards ahead of the rest, within the same daily limit', () => {
    const { q, cards } = withBoost(10, 2, 5, 50);
    expect(q.fresh.map((c) => c.id).slice(0, 2).sort()).toEqual(cards.slice(8).map((c) => c.id).sort());
    expect(q.fresh).toHaveLength(5);
  });
  it("takes no more than the percentage of the day's new cards, and the rest wait in line", () => {
    const { q, cards } = withBoost(10, 6, 6, 50);
    const first = q.fresh.slice(0, 3).map((c) => c.id);
    expect(first.every((id) => cards.slice(4).some((c) => c.id === id))).toBe(true);
    // The other boosted cards come after, in their usual place among the rest, not ahead of position 0.
    expect(q.fresh[3].id).toBe(cards[0].id);
    expect(q.fresh).toHaveLength(6);
  });
  it('keeps tagged cards first when the collection has an aspect pair somewhere else', () => {
    // The tagged cards are reverse cards, which the template sort would put after every forward card.
    const reverse = Array.from({ length: 2 }, () => makeCards({ ...omniNote({ GenerateReverse: 'y' }), id: nextId() }, NOW).find((c) => c.kind === 'reverse')!);
    const cards = [...newCards(8), ...reverse].map((c, i) => ({ ...c, position: i }));
    const boosted = new Set(reverse.map((c) => c.noteId));
    const base = { ...input({ Thai: cards }, { Thai: { newPerDay: 5, reviewsPerDay: 200 } }), boostFor: () => ({ tagged: { noteIds: boosted, percent: 50 } }) };
    const alone = treeQueue('Thai', base).fresh.map((c) => c.id);
    const paired = treeQueue('Thai', { ...base, partnerOf: new Map([['ru1', 'ru2'], ['ru2', 'ru1']]) }).fresh.map((c) => c.id);
    expect(paired.slice(0, 2).sort()).toEqual(reverse.map((c) => c.id).sort());
    expect(paired).toEqual(alone);
  });
  it('leaves the order alone with nothing tagged', () => {
    const { q, cards } = withBoost(4, 0, 20, 50);
    expect(q.fresh.map((c) => c.id)).toEqual(cards.map((c) => c.id));
  });
});

describe("treeQueue, a course's words beside the skills'", () => {
  // The skills' words are in a subdeck gathered before the course's, as they are in a real language deck.
  const numbers = newCards(12).map((c, i) => ({ ...c, position: 100 + i }));
  const course = newCards(12).map((c, i) => ({ ...c, position: i }));
  const tagged = newCards(3).map((c, i) => ({ ...c, position: 200 + i }));
  const ids = (cards: Card[]) => new Set(cards.map((c) => c.noteId));
  /** How many of the day's new cards are each kind: tagged, skill words, course words. */
  const mix = (newPerDay: number, over: Partial<Boosts> = {}, now: Date = NOW, more: Partial<TreeQueueInput> = {}) => {
    const { fresh } = treeQueue('Polski', {
      ...input({ 'Polski::Skills': numbers, 'Polski::Tier 1': [...course, ...tagged] }, { Polski: { newPerDay, reviewsPerDay: 200 } }),
      boostFor: () => ({ skill: { noteIds: ids(numbers), percent: 25, capped: ids(numbers) }, course: ids(course), ...over }), now, ...more,
    });
    return [tagged, numbers, course].map((group) => fresh.filter((c) => ids(group).has(c.noteId)).length);
  };
  it("holds the skills' words to their share and gives the course the rest", () => {
    expect(mix(10)).toEqual([0, 3, 7]);
  });
  it('gives each its share of a small limit over the days, one new card a day included', () => {
    const over = (newPerDay: number) => Array.from({ length: 20 }, (_, d) => mix(newPerDay, {}, new Date(2026, 10, 12 + d, 12)))
      .reduce((sum, day) => sum.map((n, i) => n + day[i]), [0, 0, 0]);
    expect(over(3)).toEqual([0, 15, 45]);
    expect(over(1)).toEqual([0, 5, 15]);
    expect(over(0)).toEqual([0, 0, 0]);
  });
  it('leaves the course a card on a day tagged cards take most of', () => {
    expect(mix(4, { tagged: { noteIds: ids(tagged), percent: 75 } })).toEqual([3, 0, 1]);
  });
  it("keeps them to it with no course too, though their subdeck is gathered first, until no other word is left", () => {
    expect(mix(10, { course: undefined })).toEqual([0, 3, 7]);
    expect(mix(20, { course: undefined })).toEqual([3, 5, 12]);
    expect(mix(24, { course: undefined })).toEqual([3, 9, 12]);
  });
  it("counts the share of the day's new words, not of its second cards", () => {
    // Twelve words met before, each with its reverse card released: half of the day's new cards.
    const words = Array.from({ length: 12 }, (_, i) => ({ ...omniNote({ GenerateReverse: 'y' }), id: `again${i}` }));
    const again = words.flatMap((w) => makeCards(w, NOW)).map((c) => (c.kind === 'forward' ? { ...c, sched: { ...c.sched, state: 2, scheduledDays: 10, due: new Date(2026, 11, 30, 12).toISOString() } } : c));
    const releasedFirst = releasedReverseCards(again, words, new Set());
    const cardsByDeck = new Map([['Polski::Skills', numbers], ['Polski::Tier 1', [...course, ...again]]]);
    const over = Array.from({ length: 40 }, (_, d) => mix(4, { course: undefined }, new Date(2026, 10, 12 + d, 12), { cardsByDeck, releasedFirst }))
      .reduce((sum, day) => sum.map((n, i) => n + day[i]), [0, 0, 0]);
    // 80 of the 160 are second cards, and the other 80 are 20 number words and 60 others.
    expect(over).toEqual([0, 20, 60]);
  });
  it('takes tagged cards first, at their own share', () => {
    expect(mix(10, { tagged: { noteIds: ids(tagged), percent: 20 } })).toEqual([2, 3, 5]);
  });
  it('counts a card in two groups once', () => {
    expect(mix(10, { course: new Set([...ids(course), ...ids(numbers.slice(0, 5))]) })).toEqual([0, 5, 5]);
  });
});

describe('treeQueue, released reverse and listening cards first', () => {
  // A word met earlier in Tier 3 whose reverse card is new, and fresh words in Tier 1 ahead of it in gather order.
  const word = { ...omniNote({ GenerateReverse: 'y', GenerateAudioCard: 'y' }), id: 'met' };
  const wordCards = makeCards(word, NOW).map((c) => (c.kind === 'forward' ? { ...c, sched: { ...c.sched, state: 2, scheduledDays: 10, due: new Date(2026, 10, 30, 12).toISOString() } } : c));
  const fresh = newCards(6).map((c, i) => ({ ...c, position: i }));
  const limits = { Thai: { newPerDay: 4, reviewsPerDay: 200 } };
  const run = (released: boolean) => treeQueue('Thai', {
    ...input({ 'Thai::Tier 1': fresh, 'Thai::Tier 3': wordCards }, limits),
    ...(released ? { releasedFirst: releasedReverseCards(wordCards, [word], new Set()) } : {}),
  }).fresh.map((c) => c.id);
  it('takes a started word\'s new cards before new words in an earlier tier, up to half the day\'s room', () => {
    const ids = run(true);
    expect(ids.slice(0, 2).sort()).toEqual(['met:audio', 'met:reverse']);
    expect(ids).toHaveLength(4);
    expect(ids.slice(2)).toEqual(fresh.slice(0, 2).map((c) => c.id));
  });
  it('leaves them in tier order without it', () => {
    expect(run(false)).toEqual(fresh.slice(0, 4).map((c) => c.id));
  });
  it('takes no more of them than the cap while new words wait', () => {
    const many = Array.from({ length: 4 }, (_, i) => makeCards({ ...omniNote({ GenerateReverse: 'y' }), id: `m${i}` }, NOW)
      .map((c) => (c.kind === 'forward' ? { ...c, sched: { ...c.sched, state: 2, scheduledDays: 10, due: new Date(2026, 10, 30, 12).toISOString() } } : c))).flat();
    const notes = Array.from({ length: 4 }, (_, i) => ({ ...omniNote({ GenerateReverse: 'y' }), id: `m${i}` }));
    const ids = treeQueue('Thai', { ...input({ 'Thai::Tier 1': fresh, 'Thai::Tier 3': many }, limits), releasedFirst: releasedReverseCards(many, notes, new Set()) }).fresh.map((c) => c.id);
    expect(ids.filter((id) => id.endsWith(':reverse'))).toHaveLength(2);
    expect(ids).toHaveLength(4);
  });
  it('gives the other half to new words even when the released cards come first in gather order, and fills the day with them once no word is left', () => {
    const notes = Array.from({ length: 6 }, (_, i) => ({ ...omniNote({ GenerateReverse: 'y' }), id: `m${i}` }));
    const many = notes.flatMap((note, i) => makeCards(note, NOW)
      .map((c) => ({ ...c, position: i, ...(c.kind === 'forward' ? { sched: { ...c.sched, state: 2, scheduledDays: 10, due: new Date(2026, 10, 30, 12).toISOString() } } : {}) })));
    const later = newCards(6).map((c, i) => ({ ...c, position: 50 + i }));
    const run = (words: Card[]) => treeQueue('Thai', { ...input({ Thai: [...many, ...words] }, limits), releasedFirst: releasedReverseCards(many, notes, new Set()) }).fresh.map((c) => c.id);
    expect(run(later)).toEqual(['m0:reverse', 'm1:reverse', later[0].id, later[1].id]);
    expect(run(later.slice(0, 1))).toEqual(['m0:reverse', 'm1:reverse', later[0].id, 'm2:reverse']);
    expect(run([])).toEqual(['m0:reverse', 'm1:reverse', 'm2:reverse', 'm3:reverse']);
  });
});

describe('treeQueue, waiting drill cards first', () => {
  const words = newCards(20).map((c, i) => ({ ...c, position: i }));
  const drills = newCards(6).map((c, i) => ({ ...c, position: 100 + i }));
  const course = new Set(words.map((c) => c.noteId));
  /** A deck whose course words may take the whole day, with `waiting` released drill cards behind them. */
  const run = (waiting: number, newPerDay: number, over: Partial<TreeQueueInput> = {}) => treeQueue('Polski', {
    ...input({ Polski: words, 'Polski::Skills': drills.slice(0, waiting) }, { Polski: { newPerDay, reviewsPerDay: 200 }, 'Polski::Skills': { newPerDay: 20, reviewsPerDay: 200 } }),
    boostFor: () => ({ course }), drillsFirst: new Set(drills.map((c) => c.id)), ...over,
  }).fresh.map((c) => c.id);
  const isDrill = (id: string) => drills.some((c) => c.id === id);

  it("take up to 30% of the day's new cards, and the course's words the rest", () => {
    const ids = run(6, 10);
    expect(ids).toHaveLength(10);
    expect(ids.slice(0, 3)).toEqual(drills.slice(0, 3).map((c) => c.id));
    expect(ids.slice(3)).toEqual(words.slice(0, 7).map((c) => c.id));
  });
  it('take only what is waiting, and none of the room when nothing is', () => {
    expect(run(1, 10).filter(isDrill)).toHaveLength(1);
    expect(run(0, 10)).toEqual(words.slice(0, 10).map((c) => c.id));
  });
  it('take their share of a small limit over the days, and never go over it', () => {
    const days = Array.from({ length: 10 }, (_, d) => run(6, 2, { now: new Date(2026, 10, 12 + d, 12) }));
    expect(days.every((ids) => ids.length === 2)).toBe(true);
    expect(days.flat().filter(isDrill)).toHaveLength(6);
    expect(run(6, 0)).toEqual([]);
  });
  it('get one share a day however many times Review is opened', () => {
    // Ten sittings of one new card each: the queue is built again every time, with one less to go and one more started.
    const startedToday = new Set<string>();
    for (let sitting = 0; sitting < 10; sitting++) {
      const left = (cards: Card[]) => cards.map((c) => (startedToday.has(c.id) ? { ...c, sched: { ...c.sched, state: 2, due: new Date(2026, 10, 30, 12).toISOString() } } : c));
      const [next] = treeQueue('Polski', {
        ...input({ Polski: left(words), 'Polski::Skills': left(drills) }, { Polski: { newPerDay: 10, reviewsPerDay: 200 } }, new Map([['Polski', { introduced: sitting, reviewed: 0 }]])),
        boostFor: () => ({ course }), drillsFirst: new Set(drills.map((c) => c.id)), startedToday,
      }).fresh;
      startedToday.add(next.id);
    }
    expect([...startedToday].filter(isDrill)).toHaveLength(3);
    expect(startedToday.size).toBe(10);
  });
  it("don't count a cram's new words, which come on top of the limit", () => {
    const crammed = words.slice(0, 5).map((c) => c.id);
    const at = (over: Partial<TreeQueueInput>) => run(6, 10, { startedToday: new Set(crammed), ...over }).filter(isDrill).length;
    expect(at({ cramNew: { first: new Set(), introduced: new Set(crammed) } })).toBe(3);
    expect(at({})).toBeGreaterThan(3);
  });
  it('without the share, wait behind words that fill the day', () => {
    expect(run(6, 10, { drillsFirst: undefined }).filter(isDrill)).toEqual([]);
  });
  it("still keep to their own deck's limit", () => {
    const limitsFor = (d: string) => ({ newPerDay: d === 'Polski' ? 10 : 1, reviewsPerDay: 200 });
    expect(run(6, 10, { limitsFor }).filter(isDrill)).toHaveLength(1);
  });
  it('come from queueInput: the new cards of drill notes, not of a skill card that is one fact', () => {
    const cards = [...newCards(3), ...reviewCards(1, 10)];
    const tags = [['skill', 'skill::drill::grammar-pl.czy'], ['skill'], [], ['skill', 'skill::drill::time-hours']];
    const notes = cards.map((c, i) => ({ id: c.noteId, deck: 'Polski', model: 'Basic', fields: { Front: c.noteId, Back: '' }, tags: tags[i] }));
    const built = queueInput({ cramNew: undefined, maintained: () => false, catchUpLimit: undefined, ownLimitsFor: () => undefined, drills: { perDay: () => Infinity, rank: () => 0 }, notes, cards, params: new Map(), studied: new Map(), startedToday: new Set<string>(), collection: { ...DEFAULT_COLLECTION_SETTINGS, dayStartsAtHour: H }, now: NOW });
    expect([...built.drillsFirst!]).toEqual([cards[0].id]);
  });
});

/**
 * A collection made and studied in Anki itself, and what Anki's scheduler queued for each of its
 * decks under each set of options and at each time (make-queue-vectors.py). Read here the way the
 * app reads a collection (`buildExport`, `importAnkiJson`, `studiedToday`, `queueInput`), `treeQueue`
 * has to queue the same cards in the same order.
 */
describe(`a deck's queue as Anki ${queueVectors.anki} builds it (tests/fixtures/anki/queue-vectors.json)`, () => {
  const unhex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));
  const recorded = queueVectors.rows;
  // Recorded in UTC, replayed at the same wall-clock times in this zone: every instant in the rows
  // moves by this zone's offset. A day number is already a local day, and `mod` also seeds Anki's
  // review order, so each card gets its own back once it's read.
  const shiftSecs = new Date(2026, 0, 20, 12).getTimezoneOffset() * 60;
  const isInstant = (due: number) => due > 1_000_000_000;
  const localData = (data: string) => {
    const d = JSON.parse(data || '{}');
    return JSON.stringify(typeof d.lrt === 'number' ? { ...d, lrt: d.lrt + shiftSecs } : d);
  };
  const rows: Omit<CollectionRows, 'deckConfigs' | 'config'> = {
    col: recorded.col,
    fields: recorded.fields,
    notes: recorded.notes,
    notetypes: recorded.notetypes.map((t) => ({ ...t, config: unhex(t.config) })),
    templates: recorded.templates.map((t) => ({ ...t, config: unhex(t.config) })),
    decks: recorded.decks.map((d) => ({ ...d, kind: unhex(d.kind) })),
    cards: recorded.cards.map((c) => ({ ...c, due: isInstant(c.due) ? c.due + shiftSecs : c.due, mod: c.mod + shiftSecs, data: localData(c.data) })),
    lastReviews: recorded.lastReviews.map((l) => ({ ...l, last: l.last + shiftSecs * 1000 })),
  };
  const revlog: RevlogRow[] = recorded.revlog.map((l) => ({ ...l, id: l.id + shiftSecs * 1000 }));
  const ankiMod = new Map(recorded.cards.map((c) => [String(c.id), c.mod]));

  it('has what the comparison needs', () => {
    expect(queueVectors.variants.length).toBeGreaterThan(50);
    const kinds = new Set(recorded.cards.map((c) => `${c.type}/${c.queue}`));
    // New, learning within the day and by the day, review, relearning, buried and suspended cards.
    for (const kind of ['0/0', '1/1', '1/3', '2/2', '3/1', '2/-3', '0/-3', '0/-1']) expect(kinds, kind).toContain(kind);
  });

  for (const v of queueVectors.variants) {
    it(`${v.name}, at ${v.now.replace('T', ' ')}`, () => {
      const now = new Date(v.now);
      const data = importAnkiJson(buildExport({ ...rows, deckConfigs: v.deckConfigs.map((c) => ({ ...c, config: unhex(c.config) })), config: v.config }), { now });
      const cards = data.cards.map((c) => ({ ...c, ankiMod: ankiMod.get(c.ankiId!) }));
      const collection = data.collectionSettings!;
      const studied = studiedToday({ notes: data.notes, cards, reviews: [], revlog, now, dayStartsAtHour: collection.dayStartsAtHour, ankiCounters: undefined });
      // Without Franki's own catch-up order (`catchUp`), which Anki doesn't have: these are Anki's queues.
      const input = { ...queueInput({ cramNew: undefined, maintained: () => false, catchUpLimit: undefined, ownLimitsFor: () => undefined, drills: { perDay: () => Infinity, rank: () => 0 }, notes: data.notes, cards, params: data.deckParams!, studied, startedToday: introducedTodayCards({ cards, reviews: [], revlog, now, dayStartsAtHour: collection.dayStartsAtHour }), collection, now }), catchUp: false };
      for (const [deck, anki] of Object.entries(v.queues)) {
        const q = treeQueue(deck, input);
        expect(q.order.map((c) => c.ankiId), deck).toEqual(anki.order);
        expect({ new: q.fresh.length, ...dueCounts(q) }, deck).toEqual({ new: anki.new, learning: anki.learning, reviews: anki.review });
      }
    });
  }
});

describe('withWaniKaniRow', () => {
  const rows = [
    { deck: 'A', name: 'A', depth: 0, due: 3, fresh: 2, total: 5, unstudied: 10 },
    { deck: 'A::B', name: 'B', depth: 1, due: 1, fresh: 0, total: 1, unstudied: 0 },
  ];

  it('adds WaniKani as a top-level deck, so the totals count it as Today does', () => {
    const all = withWaniKaniRow(rows, { reviews: 40, lessons: 5 });
    expect(deckListTotals(all)).toEqual({ due: 43, fresh: 7 });
    expect(all.at(-1)).toMatchObject({ name: 'WaniKani', depth: 0, due: 40, fresh: 5 });
  });

  it('adds nothing without counts', () => {
    expect(withWaniKaniRow(rows, null)).toBe(rows);
  });
});

describe("a running cram's new words (cramNew)", () => {
  const limit = { Thai: { newPerDay: 3, reviewsPerDay: 200 } };
  it('are gathered first and over the daily limit', () => {
    const cards = newCards(10);
    const cram = new Set(cards.slice(6).map((c) => c.id));
    const q = treeQueue('Thai', { ...input({ Thai: cards }, limit), cramNew: { first: cram, introduced: new Set() } });
    // The four cram words, then the three the limit allows of the rest.
    expect(q.fresh).toHaveLength(7);
    expect(q.fresh.slice(0, 4).every((c) => cram.has(c.id))).toBe(true);
    expect(q.fresh.slice(4).some((c) => cram.has(c.id))).toBe(false);
    // Without the cram, only the limit's worth.
    expect(treeQueue('Thai', input({ Thai: cards }, limit)).fresh).toHaveLength(3);
  });
  it("don't use up the day's new cards once started", () => {
    const cards = newCards(10);
    const started = new Set([cards[0].id, cards[1].id]);
    const studied = new Map([['Thai', { introduced: 2, reviewed: 0 }]]);
    // Two answered today and counted: with the limit of 3 only one ordinary card is left, unless they were the cram's.
    expect(treeQueue('Thai', input({ Thai: cards.slice(2) }, limit, studied)).fresh).toHaveLength(1);
    expect(treeQueue('Thai', { ...input({ Thai: cards }, limit, studied), cramNew: { first: new Set(), introduced: started } }).fresh).toHaveLength(3);
  });
  it('stay out from under a progress gate, which refuses extra new cards', () => {
    const cards = newCards(10);
    const cram = new Set(cards.slice(6).map((c) => c.id));
    const q = treeQueue('Thai', { ...input({ Thai: cards }, limit, new Map(), { Thai: 5 }), cramNew: { first: cram, introduced: new Set() } });
    expect(q.fresh.some((c) => cram.has(c.id))).toBe(false);
    expect(q.fresh).toHaveLength(3);
  });
});

describe('a language being maintained', () => {
  const reviews = { newPerDay: 5, reviewsPerDay: 200 };
  const day = '2026-11-11';
  function build(over: { params?: Record<string, object>; gate?: Record<string, number>; cram?: boolean } = {}) {
    const polski = [...reviewCards(3, 11), ...newCards(10)];
    const tier = newCards(4);
    const thai = newCards(10);
    const cards = [...polski, ...tier, ...thai];
    const deckOf = new Map([...polski.map((c) => [c.noteId, 'Langs::Polski'] as const), ...tier.map((c) => [c.noteId, 'Langs::Polski::Odmiana'] as const), ...thai.map((c) => [c.noteId, 'Langs::Thai'] as const)]);
    const notes = cards.map((c) => ({ id: c.noteId, deck: deckOf.get(c.noteId)!, model: 'Basic', fields: { Front: c.noteId, Back: '' }, tags: [] }));
    const params = Object.fromEntries(['Langs', 'Langs::Polski', 'Langs::Polski::Odmiana', 'Langs::Thai'].map((d) => [d, { weights: [], desiredRetention: 0.9, maxInterval: 36500, ...reviews, ...(d === 'Langs' ? { newPerDay: 50 } : {}), ...over.params?.[d] }]));
    const first = new Set(polski.slice(-2).map((c) => c.id));
    return { first, input: queueInput({
      notes, cards, params: new Map(Object.entries(params)), studied: new Map(), startedToday: new Set<string>(), gateFor: (d) => over.gate?.[d], ownLimitsFor: () => undefined, drills: { perDay: () => Infinity, rank: () => 0 },
      cramNew: over.cram ? { first, introduced: new Set() } : undefined, maintained: maintainedDecks(new Map([['pl', '2026-11-01']])),
      catchUpLimit: undefined,
      collection: { ...DEFAULT_COLLECTION_SETTINGS, dayStartsAtHour: H }, now: NOW,
    }) };
  }
  const counts = (i: TreeQueueInput) => Object.fromEntries(deckRows(i).map((r) => [r.deck, [r.due, r.fresh, r.newPerDay]]));

  it('takes no new cards in its deck or subdecks, keeps its reviews, and leaves the other languages alone', () => {
    const { input: i } = build();
    expect(counts(i)).toEqual({ Langs: [3, 5, 5], 'Langs::Polski': [3, 0, 0], 'Langs::Polski::Odmiana': [0, 0, 0], 'Langs::Thai': [0, 5, 5] });
    expect(treeQueue('Langs::Polski', i).fresh).toHaveLength(0);
    expect(treeQueue('Langs', i).fresh).toHaveLength(5);
  });

  it('takes none under a progress gate either, which stands in for the daily limit', () => {
    expect(treeQueue('Langs::Polski', build({ gate: { 'Langs::Polski': 100 } }).input).fresh).toHaveLength(0);
  });

  it("still gives the new cards asked for today with Custom Study, and none once that day is over", () => {
    expect(treeQueue('Langs::Polski', build({ params: { 'Langs::Polski': { newLimitToday: { limit: 7, day } } } }).input).fresh).toHaveLength(7);
    expect(treeQueue('Langs::Polski', build({ params: { 'Langs::Polski': { newLimitToday: { limit: 7, day: '2026-11-10' } } } }).input).fresh).toHaveLength(0);
  });

  it("still brings a running cram's new words", () => {
    const { first, input: i } = build({ cram: true });
    expect(treeQueue('Langs::Polski', i).fresh.map((c) => c.id).sort()).toEqual([...first].sort());
  });
});
