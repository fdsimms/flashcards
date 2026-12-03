import { useCallback, useEffect, useRef, useState } from 'react';
import type { CramTalk } from '../../core/cram';
import { glossesOf, glossKey } from '../../reader/cardGlosses';
import { talkGlossRequest } from '../../reader/talkGlosses';
import { kept, loadKept, rememberGlosses } from '../keptGlosses';
import type { CardGlossing, SentenceGloss } from '../useCardGlosses';
import type { Language } from '../../reader/api';

// Lines being asked about, so a re-render mid-call doesn't ask again.
const asking = new Set<string>();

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
  // What an earlier session kept on the phone, so an opened plan shows its words with no connection.
  useEffect(() => { loadKept().then(() => { if (mounted.current) setVersion((v) => v + 1); }); }, []);
  useEffect(() => {
    if (!glossing || !language) return;
    let cancelled = false;
    // Wait for the phone's copy, so a line it holds isn't asked about again.
    loadKept().then(() => {
      if (cancelled) return;
      const request = talkGlossRequest(language, talk, kept);
      if (!request) return;
      const keys = request.sentences.map((s) => glossKey(language, s.text));
      if (keys.some((k) => asking.has(k))) return;
      for (const k of keys) asking.add(k);
      const done = () => { for (const k of keys) asking.delete(k); };
      glossing.api.glosses(request.language, request.sentences).then((answer) => {
        done();
        if (!answer.ready) return;
        rememberGlosses(glossesOf(request, answer.sentences));
        if (mounted.current) setVersion((v) => v + 1);
      }, done);
    });
    return () => { cancelled = true; };
  }, [glossing, language, talk]);
  return useCallback((text, english) => {
    if (!glossing || !language) return null;
    const words = kept.get(glossKey(language, text));
    return words ? { api: glossing.api, onPlayWord: glossing.onPlayWord, onAddWord: glossing.onAddWord, language, words, english } : null;
  }, [glossing, language]);
}
