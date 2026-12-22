import type { Card } from '../core/types';
import type { Repo } from '../db/repo';

/** What the kept collection's lock has done so far (`ankiLockState`, src/db/ankiLink.ts). */
export interface AnkiLockState {
  /** How many times it was taken. */
  runs: number;
  /** Whether it's held now. */
  held: boolean;
}

/**
 * Whether anyone else (a sync, an import) held the kept collection between two readings of its lock, with
 * one write of the caller's own in between. Whoever did may have read the collection, without that
 * write in it yet, back over what the caller had just saved in Franki's tables.
 */
export function heldByAnother(before: AnkiLockState, after: AnkiLockState): boolean {
  return before.held || after.runs > before.runs + 1;
}

/**
 * After suspending, burying or flagging `cards` in Franki and then in the kept collection: when
 * something else held the collection in between, their state is saved again, or the card would be back in
 * review here and suspended in Anki. Only the state, since what held it may have brought in a newer
 * schedule. Returns the cards as they are now.
 */
export async function statesSavedAgain(
  store: Pick<Repo, 'saveCardState' | 'listCards'> & { ankiLockState(): AnkiLockState }, cards: Card[], lockAtStart: AnkiLockState,
): Promise<Card[]> {
  if (!heldByAnother(lockAtStart, store.ankiLockState())) return cards;
  for (const c of cards) await store.saveCardState(c);
  const stored = new Map((await store.listCards()).map((c) => [c.id, c]));
  return cards.map((c) => stored.get(c.id) ?? c);
}
