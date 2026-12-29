import { isBuried } from './queue';
import type { Card } from './types';

/**
 * What the review screen's menu sets on a card, as Anki has it: suspended (out of study until
 * unsuspended), buried by hand (out until the next study day), and a flag. The kept collection
 * takes the same state as Anki writes it (writeback.ts `cardStateParams`).
 */
export interface CardState {
  suspended: boolean;
  buried: boolean;
  /** 0 none, 1 red, 2 orange, 3 green, 4 blue, 5 pink, 6 turquoise, 7 purple. */
  flag: number;
}

/** Anki's flag names, by flag number (index 0 is no flag). */
export const FLAG_NAMES = ['None', 'Red', 'Orange', 'Green', 'Blue', 'Pink', 'Turquoise', 'Purple'] as const;

/**
 * A flag's name: the one the learner gave it (Anki's Rename flag, `CollectionSettings.flagLabels`), else
 * its color's. `labels` is required so every screen showing a flag says it the way Anki does.
 */
export function flagName(flag: number, labels: Record<string, string> | undefined): string {
  return labels?.[String(flag)] ?? FLAG_NAMES[flag] ?? '';
}

/** The seven flags' names in order (Red first), as `flagName` gives each. */
export function flagNames(labels: Record<string, string> | undefined): string[] {
  return [1, 2, 3, 4, 5, 6, 7].map((f) => flagName(f, labels));
}

/** What Undo says a flag change did: "Flagged this card Red", or "Removed this card's flag". `labels` as for `flagName`. */
export function flagLabel(flag: number, labels: Record<string, string> | undefined): string {
  return flag ? `Flagged this card ${flagName(flag, labels)}`.trimEnd() : "Removed this card's flag";
}

export function cardStateOf(card: Card, now: Date, dayStartsAtHour: number): CardState {
  return { suspended: card.suspended, buried: isBuried(card, now, dayStartsAtHour), flag: card.flag ?? 0 };
}

/** The card with `state` applied, as Franki keeps it: a bury is held until the next study day (`isBuried`). */
export function withCardState(card: Card, state: CardState, now: Date): Card {
  return {
    ...card,
    suspended: state.suspended,
    buriedAt: state.buried ? now.toISOString() : undefined,
    flag: state.flag || undefined,
    // The kept collection stamps the card's mod, which seeds Anki's review order.
    ankiMod: card.ankiId ? Math.floor(now.getTime() / 1000) : card.ankiMod,
  };
}

/**
 * The present copies of cards a longer piece of work read a while ago, out of the `current` ones: what it decided holds for
 * a card whose schedule is as it was then. One answered or rescheduled since, or gone, is left out, for the next time to decide.
 */
export function stillAsRead(read: readonly Card[], current: readonly Card[]): Card[] {
  // Only the cards asked about: a Map of a whole collection's took longer than the rest of it.
  const wanted = new Set(read.map((c) => c.id));
  const byId = new Map<string, Card>();
  if (wanted.size) for (const c of current) if (wanted.has(c.id)) byId.set(c.id, c);
  return read.flatMap((was) => {
    const c = byId.get(was.id);
    return c && c.sched.reps === was.sched.reps && c.sched.due === was.sched.due ? [c] : [];
  });
}

/** The cards Anki's "Bury note" buries: every card of the note that's still studied. */
export function noteCards(card: Card, cards: Card[]): Card[] {
  return cards.filter((c) => c.noteId === card.noteId && !c.retired && !c.suspended);
}
