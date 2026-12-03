import { useCallback, useEffect, useRef, useState } from 'react';
import type { CramTalk } from '../../core/cram';
import type { Word } from '../../reader/api';
import { glossesOf, glossKey } from '../../reader/cardGlosses';
import { talkGlossRequest } from '../../reader/talkGlosses';
import type { CardGlossing, SentenceGloss } from '../useCardGlosses';
import type { Language } from '../../reader/api';

// Kept for as long as the app runs, so a talking point folded and opened again asks nothing.
const kept = new Map<string, Word[]>();

/**
 * The words of a talking point's lines, asked for once from Read & Listen's server when the point is
 * shown (one call), so each can be tapped for its meaning (TalkLine). Returns each line's gloss by its
 * text, or null while it is unanswered, for a language the server doesn't gloss, or when Read & Listen
 * isn't signed in (`glossing` is what `useCardGlossing` gives): the line is then drawn as it always was.
 */
export function useTalkGlosses(glossing: CardGlossing | undefined, language: Language | undefined, talk: CramTalk): (text: string, english?: string) => SentenceGloss | null {
  const [, setVersion] = useState(0);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  useEffect(() => {
    if (!glossing || !language) return;
    const request = talkGlossRequest(language, talk, kept);
    if (!request) return;
    glossing.api.glosses(request.language, request.sentences).then((answer) => {
      if (!answer.ready) return;
      for (const [key, words] of glossesOf(request, answer.sentences)) kept.set(key, words);
      if (mounted.current) setVersion((v) => v + 1);
    }, () => undefined);
  }, [glossing, language, talk]);
  return useCallback((text, english) => {
    if (!glossing || !language) return null;
    const words = kept.get(glossKey(language, text));
    return words ? { api: glossing.api, onPlayWord: glossing.onPlayWord, onAddWord: glossing.onAddWord, language, words, english } : null;
  }, [glossing, language]);
}
