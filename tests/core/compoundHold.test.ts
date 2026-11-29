import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { hasCompounds, heldCompoundCards } from '../../src/core/compoundHold';
import { GURU_INTERVAL_DAYS } from '../../src/core/progress';
import type { Card, DeckSettings, Note, SchedState } from '../../src/core/types';
import { NOW, omniNote } from '../support/fixtures';

const DECK = 'Languages::toki pona';
const word = (id: string, entry: string, tags: string[] = []): Note => ({ ...omniNote({ Entry: entry, Language: 'toki pona' }), id, deck: DECK, tags });
const jan = word('jan', 'jan');
const pali = word('pali', 'pali');
const janPali = word('jan-pali', 'jan pali', ['compound']);
const on = new Map<string, DeckSettings>([[DECK, { holdCompounds: true }]]);

type Over = Partial<Record<Card['kind'], Partial<SchedState> & { suspended?: boolean }>>;
const cardsOf = (n: Note, over: Over = {}): Card[] =>
  makeCards(n, NOW).map((c) => {
    const { suspended = false, ...sched } = over[c.kind] ?? {};
    return { ...c, suspended, sched: { ...c.sched, ...sched } };
  });
const known: Over = { forward: { state: 2, scheduledDays: GURU_INTERVAL_DAYS } };
const learning: Over = { forward: { state: 1 } };
const held = (cards: Card[], notes: Note[], settings = on) => [...heldCompoundCards(cards, notes, settings)].sort();
const allNew = (n: Note) => cardsOf(n).map((c) => c.id).sort();

describe('heldCompoundCards', () => {
  it("holds a compound's new cards while a part is new or still in progress", () => {
    const notes = [jan, pali, janPali];
    expect(held([...cardsOf(jan, known), ...cardsOf(pali), ...cardsOf(janPali)], notes)).toEqual(allNew(janPali));
    expect(held([...cardsOf(jan, known), ...cardsOf(pali, learning), ...cardsOf(janPali)], notes)).toEqual(allNew(janPali));
  });
  it('lets it in once every part is a review a week or more out', () => {
    expect(held([...cardsOf(jan, known), ...cardsOf(pali, known), ...cardsOf(janPali)], [jan, pali, janPali])).toEqual([]);
  });
  it('does nothing unless the deck turned it on', () => {
    const cards = [...cardsOf(jan), ...cardsOf(pali), ...cardsOf(janPali)];
    expect(held(cards, [jan, pali, janPali], new Map())).toEqual([]);
    expect(held(cards, [jan, pali, janPali], new Map([[DECK, { holdCompounds: false }]]))).toEqual([]);
  });
  it("follows a parent deck's setting", () => {
    const sub = { ...janPali, deck: `${DECK}::Compounds` };
    expect(held([...cardsOf(jan), ...cardsOf(pali), ...cardsOf(sub)], [jan, pali, sub])).toEqual(allNew(sub));
  });
  it('only holds notes tagged compound', () => {
    const plain = word('jan-pali', 'jan pali');
    expect(held([...cardsOf(jan), ...cardsOf(pali), ...cardsOf(plain)], [jan, pali, plain])).toEqual([]);
  });
  it('never holds a compound with a card already started', () => {
    expect(held([...cardsOf(jan), ...cardsOf(pali), ...cardsOf(janPali, learning)], [jan, pali, janPali])).toEqual([]);
  });
  it("doesn't wait for a part that isn't coming: no note, suspended, or no forward card", () => {
    expect(held([...cardsOf(jan, known), ...cardsOf(janPali)], [jan, janPali])).toEqual([]);
    expect(held([...cardsOf(jan, known), ...cardsOf(pali, { forward: { suspended: true } }), ...cardsOf(janPali)], [jan, pali, janPali])).toEqual([]);
    const reverseOnly = { ...omniNote({ Entry: 'pali', Language: 'toki pona', SuppressFrontCard: 'y', GenerateReverse: 'y' }), id: 'pali', deck: DECK };
    expect(held([...cardsOf(jan, known), ...cardsOf(reverseOnly), ...cardsOf(janPali)], [jan, reverseOnly, janPali])).toEqual([]);
  });
  it('waits for every part of a longer compound', () => {
    const long = word('jan-pali-mute', 'jan pali mute', ['compound']);
    const mute = word('mute', 'mute');
    const notes = [jan, pali, mute, long];
    expect(held([...cardsOf(jan, known), ...cardsOf(pali, known), ...cardsOf(mute, learning), ...cardsOf(long)], notes)).toEqual(allNew(long));
    expect(held([...cardsOf(jan, known), ...cardsOf(pali, known), ...cardsOf(mute, known), ...cardsOf(long)], notes)).toEqual([]);
  });
  it('matches a part case-insensitively and in its own language only', () => {
    const upper = word('jan', '<b>Jan</b>');
    expect(held([...cardsOf(upper), ...cardsOf(pali, known), ...cardsOf(janPali)], [upper, pali, janPali])).toEqual(allNew(janPali));
    const polish = { ...jan, deck: 'Languages::Polski', fields: { ...jan.fields, Language: 'polish' } };
    expect(held([...cardsOf(polish), ...cardsOf(pali, known), ...cardsOf(janPali)], [polish, pali, janPali])).toEqual([]);
  });
});

describe('hasCompounds', () => {
  it('is true for a tagged note with a multi-word entry in the deck', () => {
    expect(hasCompounds(DECK, [jan, janPali])).toBe(true);
    expect(hasCompounds('Languages', [jan, janPali])).toBe(true);
    expect(hasCompounds(DECK, [jan, word('x', 'one', ['compound'])])).toBe(false);
    expect(hasCompounds(DECK, [jan, word('y', 'jan pona')])).toBe(false);
    expect(hasCompounds('Languages::Polski', [janPali])).toBe(false);
  });
});
