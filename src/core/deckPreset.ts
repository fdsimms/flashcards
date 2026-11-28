import { paramsForDeck } from './scheduler';
import type { DeckParams } from './types';

/**
 * The Anki preset a deck is studied with: its own, or its nearest Anki ancestor's for a deck with none
 * of its own (as `paramsForDeck`, and so the queue, finds it). Undefined for a deck with no Anki preset
 * (a filtered deck, or one Anki doesn't have). Anki options (presetService.ts) changes this preset.
 */
export function deckPresetOf(deck: string, params: Map<string, DeckParams>): { presetId: number } | undefined {
  const own = paramsForDeck(deck, params);
  if (!own || own.filtered || own.presetId === undefined) return undefined;
  return { presetId: own.presetId };
}
