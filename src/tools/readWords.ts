import type { Note } from '../core/types';
import { fillerOf, languageOfDeck } from './skills';
import { tenseVerbOf } from './tenseCards';

/**
 * Reads every note as a sentence's word and as a verb, a note at a time (`inSlices`), for what goes through them all in
 * one go straight after (`heldForLessons`): each is kept with its note, so only one not read yet takes any time.
 */
export function* readWordsSteps(notes: readonly Note[]): Generator<void, void> {
  for (const n of notes) {
    fillerOf(n, languageOfDeck(n.deck)?.language);
    tenseVerbOf(n);
    yield;
  }
}
