import { useState } from 'react';

/**
 * State that belongs to one showing of a card (`showing`, Review's key for it), and reads as `empty` for any
 * other. Cleared by an effect instead, the last card's value was still there in the next card's first frame:
 * after a typed card the screen kept the keyboard's room and the footer said Check, then both jumped back.
 */
export function useShowingState<T>(showing: string | undefined, empty: T): [T, (value: T) => void] {
  const [held, setHeld] = useState({ showing, value: empty });
  return [held.showing === showing ? held.value : empty, (value) => setHeld({ showing, value })];
}
