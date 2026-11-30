import { inheritedSetting } from './deckTree';
import type { DeckSettings } from './types';

/** The limits Deck options offers, in seconds. Off is no setting at all. */
export const SLOW_ANSWER_CHOICES = [2, 3, 5, 10] as const;

/** A card's slow answer rule: past `secs` before Show answer, `rating` is the one outlined. */
export interface SlowAnswerRule {
  secs: number;
  rating: 1 | 2;
}

/**
 * A deck's slow answer rule: its own setting, else its nearest ancestor's, else none. Off (0 or
 * unset) is no rule. It only ever outlines a rating on the answer side; the learner's tap is still
 * the only thing that reaches FSRS (tests/core/slowAnswer.test.ts).
 */
export function slowAnswerRule(deck: string, all: Map<string, DeckSettings>): SlowAnswerRule | undefined {
  const secs = inheritedSetting(deck, all, 'slowAnswerSecs');
  if (!secs || secs <= 0) return undefined;
  return { secs, rating: inheritedSetting(deck, all, 'slowAnswerRating') === 2 ? 2 : 1 };
}

/**
 * Whether answering took longer than the rule allows. `tookMs` is the time from the card coming up
 * to Show answer. A card with no measure (the app was left while it was up, or the answer was typed
 * or spoken, which takes its own time) passes `undefined` and is never slow.
 */
export function wasSlow(rule: SlowAnswerRule | undefined, tookMs: number | undefined): boolean {
  return !!rule && tookMs !== undefined && tookMs > rule.secs * 1000;
}

/**
 * The rating to outline for a slow answer: the rule's, or Again when its Hard isn't one of the
 * buttons shown (Hard turned off), since Again is the button that's there.
 */
export function slowRating(rule: SlowAnswerRule, shown: readonly number[]): 1 | 2 {
  return rule.rating === 2 && !shown.includes(2) ? 1 : rule.rating;
}

/** The line under the answer: "Took 4 seconds. Your limit for this deck is 3." */
export function slowAnswerLine(rule: SlowAnswerRule, tookMs: number): string {
  const took = Math.round(tookMs / 1000);
  return `Took ${took} ${took === 1 ? 'second' : 'seconds'}. Your limit for this deck is ${rule.secs}.`;
}
