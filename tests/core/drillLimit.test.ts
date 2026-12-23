import { describe, expect, it } from 'vitest';
import { queueInput, treeQueue } from '../../src/core/deckTree';
import { drillDeck, drillsPerDay, hasDrills, heldDrillCards } from '../../src/core/drillLimit';
import { DEFAULT_COLLECTION_SETTINGS } from '../../src/core/config';
import { newSchedState } from '../../src/core/scheduler';
import type { Card, Note } from '../../src/core/types';

const NOW = new Date(2026, 10, 11, 12);
const DRILL = ['skill', 'skill::drill::time-hours'];

const note = (id: string, deck: string, tags: string[] = DRILL): Note => ({ id, deck, model: 'Basic', fields: { Front: id, Back: '' }, tags });
const card = (noteId: string, position: number, over: Partial<Card> = {}): Card => ({
  id: `${noteId}-c`, noteId, kind: 'forward', suspended: false, retired: false, sched: newSchedState(NOW), position, ...over,
});

const NOTES = [note('a', 'Polski::Skills'), note('b', 'Polski::Skills'), note('c', 'Polski::Skills'), note('t', 'Thai::Skills'), note('u', 'Thai::Skills'), note('fact', 'Polski::Skills', ['skill']), note('word', 'Polski', [])];
const CARDS = NOTES.map((n, i) => card(n.id, i));

const starts = (n: number, rank: (note: Note) => number = () => 0) => ({ perDay: () => n, rank });
const held = (over: Partial<Parameters<typeof heldDrillCards>[0]> = {}) => [...heldDrillCards({
  cards: CARDS, notes: NOTES, startedToday: new Set(), held: undefined, rules: starts(1), now: NOW, dayStartsAtHour: 4, ...over,
})].sort();

describe('heldDrillCards', () => {
  it("holds each language deck's new drills past its first, and nothing that isn't a drill", () => {
    expect(held()).toEqual(['b-c', 'c-c', 'u-c']);
  });

  it('counts the drills already started today', () => {
    const cards = CARDS.map((c) => (c.id === 'a-c' ? { ...c, sched: { ...c.sched, state: 1 as const } } : c));
    expect(held({ cards, startedToday: new Set(['a-c']) })).toEqual(['b-c', 'c-c', 'u-c']);
  });

  it("takes the next drill when the first can't come up", () => {
    expect(held({ held: new Set(['a-c']) })).toEqual(['c-c', 'u-c']);
    expect(held({ cards: CARDS.map((c) => (c.id === 'a-c' ? { ...c, suspended: true } : c)) })).toEqual(['c-c', 'u-c']);
  });

  it('keeps the first by rank, and the one added first between equals', () => {
    expect(held({ rules: starts(1, (n) => (n.id === 'c' ? 0 : 1)) })).toEqual(['a-c', 'b-c', 'u-c']);
    expect(held({ rules: starts(2, (n) => (n.id === 'c' ? 0 : 1)) })).toEqual(['b-c']);
  });

  it('holds every one at 0, and none in a filtered deck', () => {
    expect(held({ rules: starts(0) })).toEqual(['a-c', 'b-c', 'c-c', 't-c', 'u-c']);
    expect(held({ rules: starts(0), cards: CARDS.map((c) => ({ ...c, filteredDeck: 'Custom Study Session' })) })).toEqual([]);
  });
});

describe('the limit a deck has', () => {
  it('is 1, or what the deck or one above it sets', () => {
    expect(drillsPerDay('Polski', new Map())).toBe(1);
    expect(drillsPerDay('Languages::Polski', new Map([['Languages', { drillsPerDay: 3 }]]))).toBe(3);
  });

  it('is kept on the deck the Skills subdeck is in', () => {
    expect(drillDeck('Languages::Polski::Skills')).toBe('Languages::Polski');
    expect(drillDeck('Polski')).toBe('Polski');
    expect(hasDrills('Polski', NOTES)).toBe(true);
    expect(hasDrills('Polski::Skills', NOTES)).toBe(false);
  });
});

it('queueInput leaves the drills past the limit out of the queue', () => {
  const input = queueInput({
    cramNew: undefined, maintained: () => false, ownLimitsFor: () => undefined, drills: { perDay: () => 1, rank: () => 0 }, notes: NOTES, cards: CARDS,
    params: new Map(), studied: new Map(), startedToday: new Set<string>(), collection: DEFAULT_COLLECTION_SETTINGS, now: NOW,
  });
  expect(treeQueue('Polski', input).fresh.map((c) => c.id).sort()).toEqual(['a-c', 'fact-c', 'word-c']);
});
