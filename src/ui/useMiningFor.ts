import { useCallback } from 'react';
import type { GlossLanguage } from '../reader/api';
import { deckOf } from '../reader/languages';
import { useApp } from './AppContext';
import type { PhraseMining } from './reader/ReaderPhrase';
import { useAddMinedWord } from './useAddMinedWord';

/**
 * Add to deck for a text in a given language: that language's own deck and the add that goes with it, or
 * undefined when Read & Listen names no deck for it. Ask with the language of the text on screen, never
 * the reader's current language setting: a Thai episode opened while the setting says Polish has to
 * offer Add to deck in the Thai deck, and the setting's language has nothing to do with it.
 */
export function useMiningFor(): (language: GlossLanguage | undefined) => PhraseMining | undefined {
  const { reader } = useApp();
  const addWord = useAddMinedWord();
  const settings = reader.settings;
  return useCallback((language) => {
    // `decks` is missing from a server older than the deck setting.
    const deck = language && settings?.decks ? deckOf(settings, language) : undefined;
    if (!language || !deck) return undefined;
    return { language, deck, onAdd: (entry, meaning, pronunciation, heard) => addWord({ word: entry, meaning, deck, language, pronunciation, heard }) };
  }, [settings, addWord]);
}
