import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { GURU_INTERVAL_DAYS } from '../../src/core/progress';
import { DEFAULT_AUDIO_WAIT_DAYS, DEFAULT_REVERSE_WAIT_DAYS, heldReverseCards, waitingForWord, waitSettings } from '../../src/core/reverseHold';
import type { Card, DeckSettings, Note, SchedState } from '../../src/core/types';
import { NOW, omniNote } from '../support/fixtures';

const note: Note = { ...omniNote({ GenerateReverse: 'y' }), id: 'w' };
const cardsOf = (n: Note, over: Partial<Record<Card['kind'], Partial<SchedState> & { suspended?: boolean }>> = {}): Card[] =>
  makeCards(n, NOW).map((c) => {
    const { suspended = false, ...sched } = over[c.kind] ?? {};
    return { ...c, suspended, sched: { ...c.sched, ...sched } };
  });
const none = new Map<string, DeckSettings>();
const held = (cards: Card[], notes: Note[] = [note], settings = none) => [...heldReverseCards(cards, notes, settings)];

describe('heldReverseCards', () => {
  it('holds a new reverse card while the forward card is new or in progress', () => {
    expect(held(cardsOf(note))).toEqual(['w:reverse']);
    expect(held(cardsOf(note, { forward: { state: 1 } }))).toEqual(['w:reverse']);
    expect(held(cardsOf(note, { forward: { state: 2, scheduledDays: GURU_INTERVAL_DAYS - 1 } }))).toEqual(['w:reverse']);
    expect(held(cardsOf(note, { forward: { state: 3, scheduledDays: 30 } }))).toEqual(['w:reverse']);
  });
  it('lets it in once the forward card is a review scheduled a week or more out', () => {
    expect(held(cardsOf(note, { forward: { state: 2, scheduledDays: GURU_INTERVAL_DAYS } }))).toEqual([]);
  });
  it('never holds a reverse card already started', () => {
    expect(held(cardsOf(note, { reverse: { state: 1 } }))).toEqual([]);
    expect(held(cardsOf(note, { reverse: { state: 2, scheduledDays: 3 } }))).toEqual([]);
  });
  it("doesn't wait for a forward card that isn't studied: none made, or suspended", () => {
    const reverseOnly: Note = { ...omniNote({ GenerateReverse: 'y', SuppressFrontCard: 'y' }), id: 'r' };
    expect(held(cardsOf(reverseOnly), [reverseOnly])).toEqual([]);
    expect(held(cardsOf(note, { forward: { suspended: true } }))).toEqual([]);
  });
  it('holds a new listening card the same way', () => {
    const heard: Note = { ...omniNote({ GenerateReverse: 'y', GenerateAudioCard: 'y' }), id: 'w' };
    expect(held(cardsOf(heard), [heard])).toEqual(['w:reverse', 'w:audio']);
    expect(held(cardsOf(heard, { forward: { state: 2, scheduledDays: GURU_INTERVAL_DAYS }, audio: { state: 0 } }), [heard])).toEqual([]);
    expect(held(cardsOf(heard, { audio: { state: 1 } }), [heard])).toEqual(['w:reverse']);
  });
  it('lets a listening card in sooner than a reverse card by default', () => {
    const heard: Note = { ...omniNote({ GenerateReverse: 'y', GenerateAudioCard: 'y' }), id: 'w' };
    const fwd = { forward: { state: 2, scheduledDays: DEFAULT_AUDIO_WAIT_DAYS } };
    expect(DEFAULT_AUDIO_WAIT_DAYS).toBeLessThan(DEFAULT_REVERSE_WAIT_DAYS);
    expect(held(cardsOf(heard, fwd), [heard])).toEqual(['w:reverse']);
    expect(held(cardsOf(heard, { forward: { state: 2, scheduledDays: DEFAULT_AUDIO_WAIT_DAYS - 1 } }), [heard])).toEqual(['w:reverse', 'w:audio']);
    expect(held(cardsOf(heard, { forward: { state: 3, scheduledDays: 30 } }), [heard])).toEqual(['w:reverse', 'w:audio']);
  });
  it("follows the deck's own waits, and 0 turns a wait off", () => {
    const heard: Note = { ...omniNote({ GenerateReverse: 'y', GenerateAudioCard: 'y' }), id: 'w' };
    const day1 = { forward: { state: 2, scheduledDays: 1 } };
    const set = (s: DeckSettings) => new Map([[heard.deck, s]]);
    expect(held(cardsOf(heard, day1), [heard], set({ reverseWaitDays: 1, audioWaitDays: 1 }))).toEqual([]);
    expect(held(cardsOf(heard), [heard], set({ reverseWaitDays: 0, audioWaitDays: 0 }))).toEqual([]);
    expect(held(cardsOf(heard), [heard], set({ reverseWaitDays: 0 }))).toEqual(['w:audio']);
    expect(held(cardsOf(heard, day1), [heard], set({ reverseWaitDays: 14 }))).toEqual(['w:reverse', 'w:audio']);
  });
  it('reads a wait from the deck above when the deck sets none', () => {
    expect(waitSettings('Languages::Polski', new Map([['Languages', { reverseWaitDays: 3 }]]))).toEqual({ reverse: 3, audio: DEFAULT_AUDIO_WAIT_DAYS });
    expect(waitSettings('Languages::Polski', new Map([['Languages', { audioWaitDays: 0 }], ['Languages::Polski', { audioWaitDays: 7 }]]))).toEqual({ reverse: DEFAULT_REVERSE_WAIT_DAYS, audio: 7 });
  });
  it('leaves other note types alone', () => {
    const basic: Note = { id: 'b', deck: 'Trivia', model: 'Basic', fields: { Front: 'a', Back: 'b' }, tags: [] };
    const cards: Card[] = cardsOf(note).map((c) => ({ ...c, id: `b:${c.kind}`, noteId: 'b' }));
    expect(held(cards, [basic])).toEqual([]);
  });
});

describe('waitingForWord', () => {
  it("counts a deck's held cards with its subdecks, and leaves out other decks and suspended cards", () => {
    const polish = { ...note, id: 'p', deck: 'Languages::Polski' };
    const german = { ...note, id: 'g', deck: 'Languages::Deutsch' };
    const cards = [...cardsOf(polish), ...cardsOf(german, { reverse: { suspended: true } })];
    expect(waitingForWord('Languages', cards, [polish, german], none)).toEqual({ notes: 1, cards: held(cards, [polish, german]).filter((id) => id.startsWith('p')).length });
    expect(waitingForWord('Languages::Deutsch', cards, [polish, german], none).cards).toBe(held(cards, [polish, german]).filter((id) => id.startsWith('g')).length - 1);
    expect(waitingForWord('Trivia', cards, [polish, german], none)).toEqual({ notes: 0, cards: 0 });
  });
});
