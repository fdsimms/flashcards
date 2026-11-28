import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import type { Api, Language } from '../reader/api';
import { listenKey } from '../reader/offlineApi';

/** Less than this isn't counted: opening a scene and leaving it isn't speaking. */
export const MIN_SPEAKING_SECONDS = 10;

/**
 * Time spent speaking in a Situations conversation, for the weekly review (src/core/week.ts): counted
 * while `running` and the app is in front, and sent (held while offline, `logSpeaking`) each time it
 * stops or the screen closes.
 */
export function useSpeakingTime(api: Pick<Api, 'logSpeaking'> | null | undefined, language: Language, running: boolean): void {
  const total = useRef(0);
  const since = useRef<number | null>(null);
  const latest = useRef({ api, language });
  latest.current = { api, language };

  useEffect(() => {
    const pause = () => { if (since.current !== null) { total.current += Date.now() - since.current; since.current = null; } };
    const flush = () => {
      pause();
      const seconds = Math.round(total.current / 1000);
      total.current = 0;
      const { api: to, language: lang } = latest.current;
      if (to && seconds >= MIN_SPEAKING_SECONDS) to.logSpeaking({ language: lang, kind: 'situation', seconds: Math.min(seconds, 4 * 60 * 60), key: listenKey() }).catch(() => undefined);
    };
    if (!running) return;
    if (AppState.currentState === 'active') since.current = Date.now();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') { if (since.current === null) since.current = Date.now(); } else pause();
    });
    return () => { sub.remove(); flush(); };
  }, [running]);
}
