import { useRef } from 'react';
import type { Card, Note } from '../core/types';
import { firstWords, type FirstWords } from '../tools/firstWords';

/**
 * The new words that come first (`firstWords`), worked out once each time Review loads a deck, `load` being that load's
 * own object. The queue is built again while cards are up (a skill card released a second after the first card, an edit,
 * undo), and the day's new words were settled when it was first built: asking again held up Show answer to change nothing on the screen.
 */
export function useFirstWords(): (load: object, notes: ReadonlyMap<string, Note>, cards: readonly Card[]) => FirstWords {
  const kept = useRef<{ load: object; words: FirstWords }>(undefined);
  return (load, notes, cards) => {
    if (kept.current?.load !== load) kept.current = { load, words: firstWords(notes.values(), cards) };
    return kept.current.words;
  };
}
