import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { autoAdvanceDue, autoAdvanceRating, autoAdvanceStep, type AutoAdvance } from '../core/autoAdvance';

const TICK_MS = 250;

/**
 * Anki's Auto Advance in Review (src/core/autoAdvance.ts): off when a session starts, turned on from the
 * menu. While on, each side waits its preset's seconds (from when it's shown, or from when a sheet over
 * it closes) and then moves on: the question to its answer, the answer by its action (Again, Hard or
 * Good as if pressed, Bury, or a reminder). With "Wait for audio" it holds while `audioPlaying` says a
 * sound is still going. Leaving the app turns it off, as Anki turns it off when its window loses focus.
 */
export function useAutoAdvance(o: {
  /** The settings of the card on screen's preset. */
  settings: AutoAdvance | undefined;
  /** Names the side on screen: a new one starts the wait again. */
  sideKey: string | undefined;
  revealed: boolean;
  /** A sheet, the editor or a cover is over the card: the wait stops, and starts over once it's gone. */
  paused: boolean;
  audioPlaying: () => Promise<boolean>;
  onShowAnswer: () => void;
  onAnswer: (rating: 1 | 2 | 3) => void;
  onBury: () => void;
}) {
  const [on, setOn] = useState(false);
  const [secsLeft, setSecsLeft] = useState<number>();
  const [reminder, setReminder] = useState<string>();
  // The latest callbacks, so the timer doesn't restart each render.
  const latest = useRef(o);
  latest.current = o;
  const step = autoAdvanceStep(o.settings, o.revealed);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s !== 'active') setOn(false); });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    setReminder(undefined);
    setSecsLeft(undefined);
    if (!on || o.paused || !step || !o.sideKey) return;
    const started = Date.now();
    let done = false;
    let checking = false;
    const id = setInterval(() => {
      if (done || checking) return;
      const elapsedMs = Date.now() - started;
      setSecsLeft(Math.max(0, Math.ceil(step.secs - elapsedMs / 1000)));
      if (elapsedMs < step.secs * 1000) return;
      checking = true;
      void latest.current.audioPlaying().catch(() => false).then((audioPlaying) => {
        checking = false;
        const s = latest.current.settings;
        if (done || !autoAdvanceDue({ elapsedMs, secs: step.secs, waitForAudio: !!s?.waitForAudio, audioPlaying })) return;
        done = true;
        clearInterval(id);
        const act = step.action;
        if (act === 'showAnswer') latest.current.onShowAnswer();
        else if (act === 'bury') latest.current.onBury();
        else if (act === 'reminder') setReminder(latest.current.revealed ? "The answer's time is up." : "The question's time is up.");
        else latest.current.onAnswer(autoAdvanceRating(act)!);
      });
    }, TICK_MS);
    return () => { done = true; clearInterval(id); };
  }, [on, o.paused, o.sideKey, step?.secs, step?.action]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = useCallback(() => {
    if (on) { setOn(false); return; }
    const s = latest.current.settings;
    if (!s || (s.questionSecs <= 0 && s.answerSecs <= 0)) {
      Alert.alert('Auto Advance has nothing to do here', "This deck's Anki options set no seconds to show the question or the answer. Set them under Auto Advance in Anki's deck options, then sync.");
      return;
    }
    setOn(true);
  }, [on]);

  return { on, toggle, stop: () => setOn(false), secsLeft: on && step && !o.paused ? secsLeft : undefined, reminder: on ? reminder : undefined };
}
