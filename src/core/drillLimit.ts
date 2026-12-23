import { inheritedSetting } from './deckTree';
import { isBuried, studiable } from './queue';
import { isDrillNote, isSkillsDeck, SKILLS_SUBDECK } from './skillTag';
import type { Card, DeckSettings, Note } from './types';

/**
 * How many drill cards (`isDrillNote`) can start in a day: a drill asks for several answers said aloud and takes several
 * times as long as a word, and a day that started a few in every language ran to twice its goals. Counted per language
 * deck (the deck its Skills subdeck is in), on top of the deck's new card limit, never instead of it (the owner's choice
 * from a mock, 23 December 2026). The rest are held through `queueInput`'s `held`, so the deck list, Review, the forecast
 * and a daily goal agree.
 */
export const DEFAULT_DRILLS_PER_DAY = 1;

/** The deck a drill's daily limit is kept on: the one its Skills subdeck is in, or its own deck outside one. */
export const drillDeck = (deck: string): string => (isSkillsDeck(deck) ? deck.slice(0, -(SKILLS_SUBDECK.length + 2)) : deck);

/** A deck's limit, from its own Deck options or the deck above's. */
export const drillsPerDay = (deck: string, all: Map<string, DeckSettings>): number =>
  inheritedSetting(deck, all, 'drillsPerDay') ?? DEFAULT_DRILLS_PER_DAY;

/** Whether a deck has drill cards in its Skills subdeck, so its limit has something to do. */
export const hasDrills = (deck: string, notes: readonly Note[]): boolean =>
  notes.some((n) => n.deck === `${deck}::${SKILLS_SUBDECK}` && isDrillNote(n));

/**
 * The new drill cards past their deck's limit for today, which `queueInput` holds back: each deck keeps the earliest ones
 * that could come up, less those already started today. A card in a filtered deck was asked for, so it's never held.
 */
export function heldDrillCards(a: {
  cards: readonly Card[];
  notes: Iterable<Note>;
  startedToday: ReadonlySet<string>;
  held: ReadonlySet<string> | undefined;
  limitFor: (deck: string) => number;
  now: Date;
  dayStartsAtHour: number;
}): Set<string> {
  const decks = new Map<string, string>();
  for (const n of a.notes) if (isDrillNote(n)) decks.set(n.id, drillDeck(n.deck));
  const started = new Map<string, number>();
  const waiting = new Map<string, Card[]>();
  for (const c of a.cards) {
    const deck = decks.get(c.noteId);
    if (deck === undefined) continue;
    if (a.startedToday.has(c.id)) started.set(deck, (started.get(deck) ?? 0) + 1);
    else if (c.sched.state === 0 && !c.filteredDeck && !a.held?.has(c.id) && studiable([c]).length && !isBuried(c, a.now, a.dayStartsAtHour)) {
      (waiting.get(deck) ?? waiting.set(deck, []).get(deck)!).push(c);
    }
  }
  const over = new Set<string>();
  for (const [deck, cards] of waiting) {
    const room = Math.max(0, a.limitFor(deck) - (started.get(deck) ?? 0));
    cards.sort((x, y) => (x.position ?? 0) - (y.position ?? 0) || (x.id < y.id ? -1 : 1));
    for (const c of cards.slice(room)) over.add(c.id);
  }
  return over;
}
