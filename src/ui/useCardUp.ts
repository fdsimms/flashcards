import { useEffect } from 'react';
import { cardUp } from '../core/cardUp';

/** While `studying`, a card is up or on its way: counts of the decks nobody is looking at wait until it's over (src/core/cardUp.ts). */
export function useCardUp(studying: boolean): void {
  useEffect(() => (studying ? cardUp.raise() : undefined), [studying]);
}
