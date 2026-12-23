import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { recognitionLocale } from '../core/speaking';
import { useApp } from './AppContext';
import { supportedLocales } from './useSpokenAnswer';

/**
 * Whether speech in a language can be heard: Answer by speaking is on (Settings, Speaking) and iOS recognizes the
 * language. Undefined until that's known, so something offered only then can wait for it. Read again each time the
 * screen comes back, since the setting is on another one. It doesn't open the microphone, or say whether a
 * language heard by Apple can be right now, with no connection: `useSpokenAnswer` does.
 */
export function useCanHear(speech: string | undefined): boolean | undefined {
  const { repo } = useApp();
  const [heard, setHeard] = useState<{ speech: string; can: boolean }>();
  useFocusEffect(useCallback(() => {
    if (!speech) return;
    let live = true;
    void (async () => {
      const on = await repo.answerBySpeaking().catch(() => false);
      const can = on && !!recognitionLocale(speech, await supportedLocales());
      if (live) setHeard((was) => (was?.speech === speech && was.can === can ? was : { speech, can }));
    })();
    return () => { live = false; };
  }, [repo, speech]));
  return heard && heard.speech === speech ? heard.can : undefined;
}
