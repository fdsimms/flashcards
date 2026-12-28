import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import type { LogEntry } from '../wanikani/log';

/**
 * What changes with every WaniKani answer given here. It's kept out of `useApp()`'s value on purpose: the tabs stay
 * mounted under the study screen and draw again whenever that value changes, and Today reads every card in the
 * collection again when the log does, so each answer held up the next card. `useWaniKani` writes it, and a screen
 * follows it only while it's in view (`tests/noAppStatePerAnswer.test.ts`).
 */
export interface WaniKaniAnswers {
  /** Answers given here over the last year, for Stats (log.ts). */
  log: LogEntry[];
  /** Answers given here that haven't reached WaniKani yet. */
  unsent: number;
  /** Answers WaniKani refused that the learner hasn't been shown yet (prefs.ts, `droppedText`). */
  dropped: number;
}

let answers: WaniKaniAnswers = { log: [], unsent: 0, dropped: 0 };
const listeners = new Set<() => void>();

export function noteWaniKaniAnswers(change: Partial<WaniKaniAnswers>): void {
  answers = { ...answers, ...change };
  for (const l of listeners) l();
}

/** One of these as it is now while the screen is in view, and as it was when a screen covers it: it's read again on the way back. */
export function useWaniKaniAnswers<K extends keyof WaniKaniAnswers>(key: K): WaniKaniAnswers[K] {
  const [value, setValue] = useState(answers[key]);
  useFocusEffect(useCallback(() => {
    const read = () => setValue(answers[key]);
    read();
    listeners.add(read);
    return () => { listeners.delete(read); };
  }, [key]));
  return value;
}
