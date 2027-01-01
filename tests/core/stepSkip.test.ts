import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { addCalendarDays } from '../../src/core/day';
import { previewIntervals, review, type RatingValue } from '../../src/core/scheduler';
import { goodSkipsSteps } from '../../src/core/stepSkip';
import type { Card, CardKind, Note } from '../../src/core/types';
import { NOW, omniNote } from '../support/fixtures';

const H = 4;
const note: Note = { ...omniNote({ GenerateReverse: 'y', GenerateAudioCard: 'y' }), id: 'w' };
type Over = Partial<Card['sched']> & { suspended?: boolean; retired?: boolean };
const known: Over = { state: 2, scheduledDays: 12, reps: 4, lastReview: addCalendarDays(NOW, -5).toISOString() };

const cardsOf = (over: Partial<Record<CardKind, Over>>, of: Note = note): Card[] => makeCards(of, NOW).map((c) => {
  const { suspended = false, retired = false, ...sched } = over[c.kind] ?? {};
  return { ...c, suspended, retired, sched: { ...c.sched, ...sched } };
});
/** Whether Good on the `kind` card skips its steps, with the note's cards as `over` has them. */
const skips = (over: Partial<Record<CardKind, Over>>, kind: CardKind = 'reverse', now = NOW) => {
  const cards = cardsOf(over);
  return goodSkipsSteps(cards.find((c) => c.kind === kind)!, note, cards, now, H);
};

describe('goodSkipsSteps', () => {
  it('skips the steps of a new card once the word is known from another', () => {
    expect(skips({ forward: known })).toBe(true);
    expect(skips({ forward: known }, 'audio')).toBe(true);
    expect(skips({ reverse: known }, 'forward')).toBe(true);
  });

  it("keeps them for a word's first card", () => {
    expect(skips({}, 'forward')).toBe(false);
    expect(skips({})).toBe(false);
  });

  it('keeps them once the card has been answered: a miss goes through its steps', () => {
    expect(skips({ forward: known, reverse: { state: 1, reps: 1, lastReview: NOW.toISOString() } })).toBe(false);
    expect(skips({ forward: known, reverse: { state: 3, reps: 5, lastReview: NOW.toISOString() } })).toBe(false);
  });

  it("keeps them while another of the word's cards is being learned, was forgotten or is suspended", () => {
    for (const over of [{ ...known, state: 1 }, { ...known, state: 3 }, { ...known, suspended: true }]) {
      expect(skips({ forward: over })).toBe(false);
      expect(skips({ forward: over, audio: known })).toBe(false);
    }
  });

  it("isn't stopped by a card never studied, or one the note no longer makes", () => {
    expect(skips({ forward: known, audio: { state: 0 } })).toBe(true);
    expect(skips({ forward: known, audio: { ...known, state: 1, retired: true } })).toBe(true);
    expect(skips({ forward: { ...known, retired: true } })).toBe(false);
  });

  it('keeps them on a day another of its cards was answered, which ends at 4 AM', () => {
    const at = (hour: number, day = 11) => new Date(2026, 10, day, hour);
    const answered = (when: Date) => ({ forward: { ...known, lastReview: when.toISOString() } });
    expect(skips(answered(at(11)), 'reverse', at(12))).toBe(false);
    expect(skips(answered(at(22)), 'reverse', at(1, 12))).toBe(false);
    expect(skips(answered(at(22)), 'reverse', at(5, 12))).toBe(true);
    expect(skips(answered(at(3)), 'reverse', at(12))).toBe(true);
  });

  it("looks only at the note's own cards, and only at word notes", () => {
    const other = cardsOf({ forward: known }).map((c) => ({ ...c, id: `x${c.id}`, noteId: 'x' }));
    const own = cardsOf({});
    expect(goodSkipsSteps(own.find((c) => c.kind === 'reverse')!, note, [...own, ...other], NOW, H)).toBe(false);
    const capitals: Note = { ...note, model: 'Capitals', fields: { Country: 'Peru', Capital: 'Lima', Flag: '<img>' } };
    const both: Card[] = cardsOf({ forward: known }).map((c) => ({ ...c, kind: c.kind === 'forward' ? 't0' : 't1' }));
    expect(goodSkipsSteps(both.find((c) => c.sched.state === 0)!, capitals, both, NOW, H)).toBe(false);
  });

  it('gives Good days instead of minutes, and leaves the other buttons as they were', () => {
    const cards = cardsOf({ forward: known });
    const fresh = cards.find((c) => c.kind === 'reverse')!;
    const ctx = { dayStartsAtHour: H, goodGraduates: goodSkipsSteps(fresh, note, cards, NOW, H) };
    const before = previewIntervals(fresh.sched, NOW, undefined, { dayStartsAtHour: H });
    const after = previewIntervals(fresh.sched, NOW, undefined, ctx);
    expect(before[3]).toBe('10m');
    expect(after[3]).toMatch(/^\dd$/);
    for (const r of [1, 2, 4] as RatingValue[]) expect(after[r]).toBe(before[r]);
    expect(review(fresh.sched, 3, NOW, undefined, ctx).sched.state).toBe(2);
  });
});
