import { heldCompoundCards, holdsCompounds } from './compoundHold';
import { heldCards, type SeenEvent } from './lookalikes';
import { heldReverseCards } from './reverseHold';
import { heldSeriesCards } from './seriesHold';
import { atOnce } from './slices';
import type { Card, DeckSettings, Note } from './types';

/** What the holds read: the notes, each note's lookalikes (`lookalikeIndex`), and the words seen lately (`seenEvents`). */
export interface HoldInput {
  notes: Map<string, Note>;
  deckOf: Map<string, string>;
  index: ReadonlyMap<string, ReadonlySet<string>>;
  events: SeenEvent[];
  settings: Map<string, DeckSettings>;
  now: Date;
  dayStartsAtHour: number;
}

/**
 * Every card held back today, as the deck list holds them (`loadHeld`): a lookalike of a word just seen
 * (`heldCards`), a reverse or listening card whose word isn't recognized yet (`heldReverseCards`), a
 * compound whose parts aren't known (`heldCompoundCards`), and a word waiting for the one before it in
 * its series (`heldSeriesCards`). Over every card, so Review works it out when it builds the queue.
 */
export const heldNow = (cards: readonly Card[], input: HoldInput): Set<string> => atOnce(heldNowSteps(cards, input));

/** `heldNow` one hold at a time (`inSlices`). */
export function* heldNowSteps(cards: readonly Card[], input: HoldInput): Generator<void, Set<string>> {
  const notes = [...input.notes.values()];
  const held = new Set(heldCards({ cards: cards as Card[], deckOf: input.deckOf, index: input.index, events: input.events, settings: input.settings, now: input.now, dayStartsAtHour: input.dayStartsAtHour }));
  for (const hold of [heldReverseCards, heldCompoundCards, heldSeriesCards]) {
    yield;
    for (const id of hold(cards, notes, input.settings)) held.add(id);
  }
  return held;
}

/**
 * Which cards an answer to `noteId` newly holds back, as `heldNow` would once the queue is built again,
 * worked out from that note alone, since the answer is the only thing that changed. `input.events`
 * includes the answer. `cards` are every card before the answer, `changed` the ones it wrote.
 *
 * - A lookalike is held by a word seen, so only the answered word's own lookalikes can be newly held.
 * - A reverse or listening card waits on its own note's forward card, so only the answered note's.
 * - A compound waits on its parts, so a part answered Again can hold it again: worked out over every
 *   card, but only when some deck holds compounds at all.
 * - An answer never holds a word of a series: starting a word only lets the next one in.
 */
export function heldByAnswer(noteId: string, cards: readonly Card[], changed: readonly Card[], input: HoldInput): (card: Card) => boolean {
  const byId = new Map(changed.map((c) => [c.id, c]));
  const after = (list: readonly Card[]) => list.map((c) => byId.get(c.id) ?? c);
  const note = input.notes.get(noteId);
  const waiting = new Set(note ? heldReverseCards(after(cards.filter((c) => c.noteId === noteId)), [note], input.settings) : []);
  if (holdsCompounds(input.notes.values(), input.settings)) for (const id of heldCompoundCards(after(cards), [...input.notes.values()], input.settings)) waiting.add(id);
  const lookalikes = input.index.get(noteId);
  return (card) => waiting.has(card.id) || (!!lookalikes?.has(card.noteId) && heldCards({
    cards: [card], deckOf: input.deckOf, index: input.index, events: input.events, settings: input.settings, now: input.now, dayStartsAtHour: input.dayStartsAtHour,
  }).size > 0);
}
