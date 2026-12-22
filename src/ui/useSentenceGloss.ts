import { useEffect, useState } from 'react';
import type { GlossLanguage, Word } from '../reader/api';
import { glossesOf, glossKey, type GlossRequest } from '../reader/cardGlosses';
import { useApp } from './AppContext';
import { kept, loadKept, rememberGlosses } from './keptGlosses';
import { useCardGlossing } from './useCardGlossing';
import type { SentenceGloss } from './useCardGlosses';

// Sentences asked about since the app started, or being asked about now: what was kept from an
// earlier run is shown at once and asked about again, so a word added since stops showing as new.
const asked = new Set<string>();
// Who to tell when an answer arrives: the same sentence can be on screen twice.
const listeners = new Set<() => void>();

/**
 * One practice sentence as words to tap (CardSentence), as useCardGlosses gives a card's example
 * sentences. Undefined while Read & Listen is off, names no deck for `language`, or hasn't
 * answered: the sentence is then drawn as plain text.
 */
export function useSentenceGloss(language: GlossLanguage, text: string, english: string): SentenceGloss | undefined {
  const { repo } = useApp();
  const glossing = useCardGlossing(repo);
  // With no deck for the language, Add to deck would have nowhere to put the word.
  const on = glossing?.glossDecks[language] ? glossing : undefined;
  const key = glossKey(language, text);
  const [, setVersion] = useState(0);
  useEffect(() => {
    const listener = () => setVersion((v) => v + 1);
    listeners.add(listener);
    void loadKept().then(listener);
    return () => { listeners.delete(listener); };
  }, []);
  useEffect(() => {
    if (!on || !text || asked.has(key)) return;
    asked.add(key);
    const request: GlossRequest = { language, sentences: [{ text, english }] };
    // Not answered (the server's still reading the deck, or it's out of reach): asked again next time.
    const askAgain = () => { asked.delete(key); };
    on.api.glosses(language, request.sentences).then((answer) => {
      if (!answer.ready) { askAgain(); return; }
      rememberGlosses(glossesOf(request, answer.sentences));
      for (const tell of listeners) tell();
    }, askAgain);
  }, [on, key, language, text, english]);
  const words: Word[] | undefined = on ? kept.get(key) : undefined;
  return on && words ? { api: on.api, onPlayWord: on.onPlayWord, onAddWord: on.onAddWord, language, words, english } : undefined;
}
