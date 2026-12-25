import { deckLineage, inheritedSetting, newLimitOf } from './deckTree';
import { isBuried, studiable } from './queue';
import { isDrillNote, isSkillsDeck, SKILLS_SUBDECK } from './skillTag';
import type { Card, DeckParams, DeckSettings, Note } from './types';

/**
 * How many drill cards (`isDrillNote`) can start in a day: a drill asks for several answers said aloud and takes several
 * times as long as a word, and a day that started a few in every language ran to twice its goals. Counted per language
 * deck (the deck its Skills subdeck is in), on top of the deck's new card limit, never instead of it (the owner's choice
 * from a mock, 23 December 2026). The rest are held through `queueInput`'s `held`, so the deck list, Review, the forecast
 * and a daily goal agree.
 */
export const DEFAULT_DRILLS_PER_DAY = 1;
/**
 * And in a deck studied seriously (`BIG_DECK`): at one a day a course's grammar fell behind its words, and at two a simulated
 * learner of Polish said 39% of new sentences by day 60 instead of 28%, for about a minute more a day (`npm run sim`, three
 * seeds, 25 December 2026; four a day did no better than two). A small goal keeps to one, where a second drill is most of its day.
 */
export const BIG_DECK_DRILLS_PER_DAY = 2;
/**
 * What makes a deck a big one: its daily goal in minutes, or in cards (that many minutes of reviews at `DEFAULT_REVIEW_SECONDS`),
 * or with no goal its daily new card limit (Start from zero's is this). A goal's own new cards aren't asked: they're worked out
 * from the month the drills are part of, and change from day to day.
 */
export const BIG_DECK = { minutes: 20, cards: 150, newPerDay: 15 } as const;

/** The deck a drill's daily limit is kept on: the one its Skills subdeck is in, or its own deck outside one. */
export const drillDeck = (deck: string): string => (isSkillsDeck(deck) ? deck.slice(0, -(SKILLS_SUBDECK.length + 2)) : deck);

/** What the queue is told about new drill cards (`drillRules`, src/tools/drillOrder.ts). */
export interface DrillRules {
  /** How many a language deck starts a day (`drillsPerDay`). */
  perDay: (deck: string) => number;
  /** Which start first: the lowest, and the one added first between equals. */
  rank: (note: Note) => number;
}

/** The minutes a day a deck in the time budget can expect: its weight's share of the total it was last tuned for. */
function budgetMinutes(own: DeckSettings, all: Map<string, DeckSettings>): number {
  let weights = 0;
  for (const s of all.values()) weights += s.budgetWeight ?? 0;
  return own.goalTuned?.budget && weights ? (own.goalTuned.goal * own.budgetWeight!) / weights : 0;
}

/** Whether a deck is studied enough a day for `BIG_DECK_DRILLS_PER_DAY`: by the goal nearest on the way up, else its own new card limit. */
function isBigDeck(deck: string, all: Map<string, DeckSettings>, params: Map<string, DeckParams>): boolean {
  const goal = deckLineage(deck).reverse().map((d) => all.get(d)).find((s) => s?.budgetWeight || s?.dailyGoal);
  if (goal?.budgetWeight) return budgetMinutes(goal, all) >= BIG_DECK.minutes;
  if (goal?.dailyGoal) return goal.dailyGoal >= (goal.goalUnit === 'minutes' ? BIG_DECK.minutes : BIG_DECK.cards);
  return newLimitOf(deck, params, all.get(deck)) >= BIG_DECK.newPerDay;
}

/** A deck's limit: its own Deck options' or the deck above's, else by how much is studied in it a day. */
export const drillsPerDay = (deck: string, all: Map<string, DeckSettings>, params: Map<string, DeckParams>): number =>
  inheritedSetting(deck, all, 'drillsPerDay') ?? (isBigDeck(deck, all, params) ? BIG_DECK_DRILLS_PER_DAY : DEFAULT_DRILLS_PER_DAY);

/** Whether a deck has drill cards in its Skills subdeck, so its limit has something to do. */
export const hasDrills = (deck: string, notes: readonly Note[]): boolean =>
  notes.some((n) => n.deck === `${deck}::${SKILLS_SUBDECK}` && isDrillNote(n));

/**
 * The new drill cards past their deck's limit for today, which `queueInput` holds back: each deck keeps the first ones by
 * `rank` that could come up, less those already started today. A card in a filtered deck was asked for, so it's never held.
 */
export function heldDrillCards(a: {
  cards: readonly Card[];
  notes: Iterable<Note>;
  startedToday: ReadonlySet<string>;
  held: ReadonlySet<string> | undefined;
  rules: DrillRules;
  now: Date;
  dayStartsAtHour: number;
}): Set<string> {
  const decks = new Map<string, string>();
  const drills = new Map<string, Note>();
  for (const n of a.notes) if (isDrillNote(n)) { decks.set(n.id, drillDeck(n.deck)); drills.set(n.id, n); }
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
    const room = Math.max(0, a.rules.perDay(deck) - (started.get(deck) ?? 0));
    if (cards.length <= room) continue;
    const rank = new Map(cards.map((c) => [c.id, a.rules.rank(drills.get(c.noteId)!)]));
    cards.sort((x, y) => rank.get(x.id)! - rank.get(y.id)! || (x.position ?? 0) - (y.position ?? 0) || (x.id < y.id ? -1 : 1));
    for (const c of cards.slice(room)) over.add(c.id);
  }
  return over;
}
