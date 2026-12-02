import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { heldSeriesCards, waitingForSeries } from '../../src/core/seriesHold';
import type { Card, Note, SchedState } from '../../src/core/types';
import { NOW, omniNote } from '../support/fixtures';

const DECK = 'Polski';
const word = (entry: string, over: Record<string, string> = {}, deck = DECK): Note => ({ ...omniNote({ Entry: entry, Language: 'Polish', ...over }), id: entry, deck, tags: ['numeral'] });
const cardsOf = (n: Note, sched: Partial<SchedState> & { suspended?: boolean } = {}): Card[] =>
  makeCards(n, NOW).map((c) => {
    const { suspended = false, ...rest } = sched;
    return c.kind === 'forward' ? { ...c, suspended, sched: { ...c.sched, ...rest } } : c;
  });
const started = { state: 1 };
const newIds = (n: Note) => cardsOf(n).map((c) => c.id).sort();
const held = (cards: Card[], notes: Note[]) => [...heldSeriesCards(cards, notes)].sort();

describe('heldSeriesCards', () => {
  const [siedem, osiem, dziewiec] = ['siedem', 'osiem', 'dziewięć'].map((w) => word(w));

  it('lets only the earliest unstarted word of a series in', () => {
    expect(held([...cardsOf(siedem), ...cardsOf(osiem), ...cardsOf(dziewiec)], [siedem, osiem, dziewiec])).toEqual([...newIds(osiem), ...newIds(dziewiec)].sort());
  });
  it('lets the next word in once the one before it is started', () => {
    expect(held([...cardsOf(siedem, started), ...cardsOf(osiem), ...cardsOf(dziewiec)], [siedem, osiem, dziewiec])).toEqual(newIds(dziewiec));
  });
  it('orders across the number tables: eighty waits for eight hundred only after the earlier tens', () => {
    const siedemdziesiat = word('siedemdziesiąt');
    const osiemdziesiat = word('osiemdziesiąt');
    const osiemset = word('osiemset');
    const notes = [osiemset, osiemdziesiat, siedemdziesiat];
    const cards = notes.flatMap((n) => cardsOf(n));
    expect(held(cards, notes)).toEqual([...newIds(osiemdziesiat), ...newIds(osiemset)].sort());
    const after = [...cardsOf(siedemdziesiat, started), ...cardsOf(osiemdziesiat, started), ...cardsOf(osiemset)];
    expect(held(after, notes)).toEqual([]);
  });
  it('orders months, ordinals and the week (Monday first)', () => {
    const [sty, lut] = ['styczeń', 'luty'].map((w) => word(w));
    expect(held([...cardsOf(sty), ...cardsOf(lut)], [sty, lut])).toEqual(newIds(lut));
    const [pierwszy, drugi] = ['pierwszy', 'drugi'].map((w) => word(w));
    expect(held([...cardsOf(drugi), ...cardsOf(pierwszy)], [drugi, pierwszy])).toEqual(newIds(drugi));
    const [pon, niedziela] = ['poniedziałek', 'niedziela'].map((w) => word(w));
    expect(held([...cardsOf(pon), ...cardsOf(niedziela)], [pon, niedziela])).toEqual(newIds(niedziela));
  });
  it('keeps one series from holding another, and one language from holding another', () => {
    const lut = word('luty');
    const german = word('zwei', { Language: 'German' });
    expect(held([...cardsOf(siedem), ...cardsOf(lut), ...cardsOf(german)], [siedem, lut, german])).toEqual([]);
    expect(held([...cardsOf(siedem), ...cardsOf(german)], [siedem, german])).toEqual([]);
  });
  it("doesn't wait for a word that isn't coming: no note, suspended, or no forward card", () => {
    expect(held([...cardsOf(osiem), ...cardsOf(dziewiec)], [osiem, dziewiec])).toEqual(newIds(dziewiec));
    expect(held([...cardsOf(siedem, { suspended: true }), ...cardsOf(osiem)], [siedem, osiem])).toEqual([]);
    const reverseOnly = { ...siedem, fields: { ...siedem.fields, SuppressFrontCard: 'y', GenerateReverse: 'y' } };
    expect(held([...cardsOf(reverseOnly), ...cardsOf(osiem)], [reverseOnly, osiem])).toEqual([]);
  });
  it("doesn't hold a word with a card already started, or a word in no series", () => {
    expect(held([...cardsOf(siedem), ...cardsOf(osiem, started)], [siedem, osiem])).toEqual([]);
    const kot = word('kot');
    expect(held([...cardsOf(siedem), ...cardsOf(kot)], [siedem, kot])).toEqual([]);
  });
  it("matches an entry without its markup or bracketed note, in any case", () => {
    const bold = word('<b>Osiem</b> (8)');
    expect(held([...cardsOf(siedem), ...cardsOf(bold)], [siedem, bold])).toEqual(newIds(bold));
  });
  it("doesn't let a word in another top-level deck block", () => {
    const elsewhere = word('siedem', {}, 'Other');
    expect(held([...cardsOf({ ...elsewhere, id: 'x' }), ...cardsOf(osiem)], [{ ...elsewhere, id: 'x' }, osiem])).toEqual([]);
  });
});

describe('waitingForSeries', () => {
  it("counts a deck's held cards with its subdecks, leaving out other decks and suspended cards", () => {
    const siedem = word('siedem');
    const osiem = word('osiem', {}, 'Polski::Skills');
    const cards = [...cardsOf(siedem), ...cardsOf(osiem)];
    expect(waitingForSeries('Polski', cards, [siedem, osiem])).toEqual({ notes: 1, cards: newIds(osiem).length });
    expect(waitingForSeries('Other', cards, [siedem, osiem])).toEqual({ notes: 0, cards: 0 });
    const suspended = cards.map((c) => (c.noteId === 'osiem' ? { ...c, suspended: true } : c));
    expect(waitingForSeries('Polski', suspended, [siedem, osiem])).toEqual({ notes: 0, cards: 0 });
  });
});
