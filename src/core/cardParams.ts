import { drillMaxDays } from '../tools/skills';
import { cardHomeDeck } from './deckTree';
import { paramsForDeck } from './scheduler';
import { answerParams } from './skillTag';
import type { Card, DeckParams, Note } from './types';

/**
 * The settings a card is answered with: its home deck's, with a drill card held to its cap of a week or a month
 * (`answerParams`) unless it is one thing to know (`drillMaxDays`). Review answers by it and the forecast plays by it, so a
 * daily goal plans for drills coming back that often rather than many months apart.
 */
export function cardAnswerParams(card: Card, note: Pick<Note, 'deck' | 'tags'>, params: Map<string, DeckParams>): DeckParams | undefined {
  return answerParams(paramsForDeck(cardHomeDeck(card, note.deck), params), note, drillMaxDays(note.tags));
}
