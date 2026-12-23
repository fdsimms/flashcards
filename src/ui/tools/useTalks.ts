import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { failureText } from '../../core/failure';
import type { Api, Language } from '../../reader/api';
import { listenKey } from '../../reader/offlineApi';
import { talkNow, unchecked, withAnotherTopic, withCheck, type TalkNow, type TalkState } from '../../reader/talk';
import { changeTalks, loadTalks, saveTalk, subscribeTalks, talks } from '../../reader/talkStorage';
import { markCaseMistakes } from '../caseMistakes';
import { loadParticle } from '../speakerPref';
import { soundOf } from './talkSound';
import type { TalkHeard } from './useTalkMic';

/** The One-minute talks kept on the phone, once read; undefined until then. */
export function useTalkState(): TalkState | undefined {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    void loadTalks().then(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, []);
  const state = useSyncExternalStore(subscribeTalks, talks);
  return ready ? state : undefined;
}

/** The talks being checked now, by when they were given: one is never sent twice at once, whichever screen asks. */
const sending = new Set<number>();

/**
 * A language's talk for today, and what's done with it: keeping one, having the server count its words and
 * correct it (also one talked while it couldn't be reached, when the screen next opens), and Another topic.
 */
export function useTalks(api: Api | null, language: Language, today: string) {
  const state = useTalkState();
  const now = useMemo<TalkNow | undefined>(() => state && talkNow(state, language, today), [state, language, today]);
  const waiting = useMemo(() => (state ? unchecked(state, language) : []), [state, language]);
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const asked = useRef(0);

  const check = useCallback(async () => {
    if (!api) return;
    const mine = ++asked.current;
    setChecking(true);
    setFailed(null);
    try {
      for (const { talk, topic, fix } of unchecked(await loadTalks(), language)) {
        if (sending.has(talk.at)) continue;
        sending.add(talk.at);
        try {
          const particle = language === 'th' ? await loadParticle() : undefined;
          const got = await api.checkTalk({ language, topic, text: talk.text ?? '', fix, ...(particle ? { particle } : {}) });
          await changeTalks((s) => withCheck(s, language, talk.at, got), talk.day);
          markCaseMistakes(language, got.fixes.map((f) => f.mistake));
        } finally {
          sending.delete(talk.at);
        }
      }
    } catch (e) {
      if (asked.current === mine) setFailed(failureText(e, { next: 'Your talk is kept. Try again.' }));
    } finally {
      if (asked.current === mine) setChecking(false);
    }
  }, [api, language]);

  // When the screen opens, and again in each language it's changed to.
  useEffect(() => { void check(); }, [check]);

  return {
    now,
    /** A talk is still to be checked, and whether that's happening now or why it didn't. */
    unchecked: waiting.length > 0,
    checking,
    failed,
    check,
    /** Keeps a minute just talked, given on the study day `day`, then has it checked. Rejects when it couldn't be saved. */
    keep: async (heard: TalkHeard, day: string) => {
      const { seconds, pauses, text, marks } = heard;
      const at = Date.now();
      await saveTalk(language, { at, day, seconds, pauses, text, marks, fixes: [] }, await soundOf(heard.parts));
      api?.logSpeaking({ language, kind: 'talk', seconds, key: listenKey() }).catch(() => undefined);
      void check();
    },
    anotherTopic: () => changeTalks((s) => withAnotherTopic(s, language, today), today),
  };
}
