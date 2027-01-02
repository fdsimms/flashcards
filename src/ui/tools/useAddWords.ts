import { useState } from 'react';
import type { Api, Language } from '../../reader/api';
import { haptic } from '../haptics';
import { loadParticle } from '../speakerPref';
import { useWordInDeck } from '../useWordInDeck';
import type { AddingWords } from './AddWord';

/** Add for a word of How it went, or of a talk's corrections: to the note queue of `deck`, once there's one to add to. */
export function useAddWords({ repo, readerApi, language, deck }: { repo: Parameters<typeof useWordInDeck>[0]; readerApi: Api | null; language: Language; deck: string | null | undefined }): AddingWords {
  const [added, setAdded] = useState<AddingWords['added']>({});
  const wordInDeck = useWordInDeck(repo);
  const add = async (api: Api, to: string, { word, english }: { word: string; english: string }) => {
    setAdded((a) => ({ ...a, [word]: 'adding' }));
    try {
      await api.queueNotes(language, to, [{ entry: word, meaning: english }], language === 'th' ? await loadParticle() : undefined);
      setAdded((a) => ({ ...a, [word]: 'added' }));
      haptic.success();
    } catch {
      setAdded((a) => ({ ...a, [word]: 'failed' }));
    }
  };
  return { added, inDeck: (word) => wordInDeck(deck ?? undefined, word), onAdd: readerApi && deck ? (w) => void add(readerApi, deck, w) : null };
}
