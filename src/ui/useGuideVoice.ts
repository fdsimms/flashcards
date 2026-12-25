import { useCallback, useEffect } from 'react';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { guideWords } from '../tools/guideWords';
import { useApp } from './AppContext';
import { drillClip } from './drillClips';
import { useRecordedVoice } from './useRecordedVoice';

/**
 * Says How it sounds' words (`useRecordedVoice`), each recorded once and kept for offline use. With
 * `ahead`, opening the guide records all of the language's words (about 40), one at a time, so each tap
 * plays at once and the guide works with no connection after. It stops at the first that can't be recorded:
 * the server is out of reach, or the language has no Azure voice.
 */
export function useGuideVoice(language: Language, { ahead }: { ahead: boolean }) {
  const { repo, reader: { api } } = useApp();
  const { say } = useRecordedVoice(repo);
  const { speech } = LANGUAGES[language];
  useEffect(() => {
    if (!ahead || !api) return;
    let live = true;
    (async () => {
      for (const word of guideWords(language)) {
        if (!live || !(await drillClip(repo, api, word, speech, { keep: true }))) return;
      }
    })();
    return () => { live = false; };
  }, [ahead, repo, api, language, speech]);
  return useCallback((word: string) => { void say(word, speech, { word: true, keep: true }); }, [say, speech]);
}
