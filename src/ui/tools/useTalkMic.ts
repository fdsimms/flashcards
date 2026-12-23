import { File } from 'expo-file-system';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { sounding } from '../../core/sounding';
import { speakingErrorText } from '../../core/speaking';
import { CLOSE_MS, LISTEN_DELAY_MS } from '../../reader/handsFree';
import { TALK_SECONDS } from '../../reader/talk';
import { listenLevel, startListening, withMark, type Listening, type Mark } from '../../reader/talkHearing';
import { useSpokenAnswer } from '../useSpokenAnswer';

const KEEP_AWAKE_TAG = 'one-minute-talk';
/** "Didn't hear anything": what iOS says after a long quiet, which here is only the learner thinking. */
const NOTHING_HEARD = speakingErrorText('no-speech');
const NOT_ALLOWED = speakingErrorText('not-allowed');
const STOPPED = "The microphone stopped, so this talk wasn't kept. Start again when you're ready.";
const LEFT_APP = "The talk stopped when you left Franki, so it wasn't kept. Start again when you're ready.";

/** How many bars the level wave has, each a tenth of a second. */
export const WAVE_BARS = 15;
const FLAT: number[] = Array(WAVE_BARS).fill(0);
/** The microphone's loudness (-2 to 10) that fills a bar. */
const LOUD = 8;

/** The minute starts with the microphone's first measurement. One that sends none starts this long after it opens. */
const NO_LEVEL_MS = 1500;
/** An opening shorter than this that heard nothing failed, and this many in a row end the talk. */
const FAILED_MS = 1500;
const MAX_FAILED = 3;

export type TalkPhase = 'idle' | 'opening' | 'talking' | 'ending';

/** What a minute came to: how long, how often they went quiet, the words and when each was heard, and the sound, in pieces if iOS closed the microphone. */
export interface TalkHeard {
  seconds: number;
  pauses: number;
  text: string;
  marks: Mark[];
  parts: { at: number; uri: string }[];
}

interface Run {
  startedAt: number;
  /** When the microphone now open was opened (ms), and when its sound began, in seconds from the start; null until it measures. */
  openedAt: number;
  soundFrom: number | null;
  /** The words heard by the openings before this one. */
  before: string;
  text: string;
  marks: Mark[];
  hears: Listening | null;
  parts: TalkHeard['parts'];
  failed: number;
  seconds: number;
}
const fresh = (): Run => ({ startedAt: 0, openedAt: 0, soundFrom: null, before: '', text: '', marks: [], hears: null, parts: [], failed: 0, seconds: 0 });

/**
 * The microphone for a One-minute talk: open for the whole minute, whatever the quiet, and opened again when iOS
 * closes it. Only the minute, Stop, leaving the app or a microphone that no longer works ends it. The words are
 * collected but not shown (`left` and `levels` are all the screen gets), so nobody reads themselves while they talk.
 */
export function useTalkMic({ speech, onDone, onProblem }: {
  /** The language as the recognizer takes it (th-TH). */
  speech: string;
  /** The minute is over. The recordings are the caller's to keep or delete. */
  onDone: (heard: TalkHeard) => void;
  /** It ended without a talk, and why. */
  onProblem: (text: string) => void;
}) {
  const [phase, setPhaseState] = useState<TalkPhase>('idle');
  // Read by the recognizer's callbacks and the timers, which outlive the render that set them.
  const phaseRef = useRef<TalkPhase>('idle');
  const setPhase = (p: TalkPhase) => { phaseRef.current = p; setPhaseState(p); };
  const [left, setLeft] = useState(TALK_SECONDS);
  const levels = useSharedValue(FLAT);
  // The same bars, on this side: reading them back from the animation would wait on it.
  const bars = useRef(FLAT);
  const run = useRef(fresh());
  const latest = useRef({ onDone, onProblem });
  latest.current = { onDone, onProblem };
  const elapsed = () => (Date.now() - run.current.startedAt) / 1000;

  const begin = () => {
    const now = Date.now();
    run.current.startedAt = now;
    run.current.hears = startListening(now);
    setPhase('talking');
  };

  const target = useSpokenAnswer(speech, {
    continuous: true,
    keepTake: 'small',
    onBeforeListen: () => sounding.stop(),
    onTake: (uri) => {
      // Comes before the microphone counts as closed. Once the talk is over (it was given up on), nobody wants it.
      if (phaseRef.current === 'idle') { remove([uri]); return; }
      run.current.parts.push({ at: run.current.soundFrom ?? 0, uri });
    },
    onHeard: (text) => {
      const r = run.current;
      if (phaseRef.current !== 'talking' && phaseRef.current !== 'ending') return;
      r.text = `${r.before} ${text}`.replace(/\s+/g, ' ').trim();
      r.marks = withMark(r.marks, r.text.length, Math.min(TALK_SECONDS, elapsed()));
    },
    onLevel: (level) => {
      if (phaseRef.current === 'opening') begin();
      if (phaseRef.current !== 'talking') return;
      const r = run.current;
      r.soundFrom ??= elapsed();
      r.hears = listenLevel(r.hears!, level, Date.now());
      bars.current = [...bars.current.slice(1), Math.max(0, Math.min(1, level / LOUD))];
      levels.value = bars.current;
    },
  });
  const mic = useRef(target);
  mic.current = target;

  const giveUp = useCallback((why: string) => {
    if (phaseRef.current === 'idle') return;
    setPhase('idle');
    mic.current.cancel();
    remove(run.current.parts.map((p) => p.uri));
    run.current = fresh();
    latest.current.onProblem(why);
  }, []);

  const end = useCallback(() => {
    if (phaseRef.current !== 'talking') return;
    run.current.seconds = Math.min(TALK_SECONDS, Math.round(elapsed()));
    setPhase('ending');
  }, []);

  const problem = target.problem === NOTHING_HEARD ? null : target.problem;

  // The microphone opened, or closed by itself: before the minute began that's the end of it; during it, it opens again.
  useEffect(() => {
    const r = run.current;
    if (target.listening) {
      r.openedAt = Date.now();
      if (phase !== 'opening') return;
      const t = setTimeout(() => { if (phaseRef.current === 'opening') begin(); }, NO_LEVEL_MS);
      return () => clearTimeout(t);
    }
    if (phase === 'opening') {
      if (problem || r.openedAt) giveUp(problem === NOT_ALLOWED ? problem : STOPPED);
      return;
    }
    if (phase !== 'talking') return;
    r.failed = r.text !== r.before || Date.now() - r.openedAt >= FAILED_MS ? 0 : r.failed + 1;
    // A call or a lost connection: what was said up to here is kept, as if Stop was tapped.
    if (problem || r.failed >= MAX_FAILED) { end(); return; }
    r.before = r.text;
    r.soundFrom = null;
    const t = setTimeout(() => { void mic.current.start(); }, LISTEN_DELAY_MS);
    return () => clearTimeout(t);
  }, [target.listening, phase, problem, end, giveUp]);

  // The clock runs from the start whatever the microphone does.
  useEffect(() => {
    if (phase !== 'talking') return;
    const t = setInterval(() => {
      setLeft(Math.max(0, Math.ceil(TALK_SECONDS - elapsed())));
      if (elapsed() >= TALK_SECONDS) end();
    }, 200);
    return () => clearInterval(t);
  }, [phase, end]);

  // Ending: the microphone is asked to finish, which can still change the last words, and the talk is handed over once
  // it has closed (its recording has come by then), or after `CLOSE_MS` if it doesn't.
  useEffect(() => {
    if (phase !== 'ending') return;
    const done = () => {
      const { seconds, text, marks, parts, hears } = run.current;
      run.current = fresh();
      setPhase('idle');
      latest.current.onDone({ seconds, text, marks, parts, pauses: hears?.pauses ?? 0 });
    };
    // Asked even when it isn't listening, so one about to open again doesn't.
    mic.current.stop();
    if (!target.listening) { done(); return; }
    const t = setTimeout(() => { mic.current.cancel(); done(); }, CLOSE_MS);
    return () => clearTimeout(t);
  }, [phase, target.listening]);

  const running = phase !== 'idle';
  // iOS keeps no microphone open for an app in the background. (Not 'inactive', which the microphone's own permission alert causes.)
  useEffect(() => {
    if (!running) return;
    const sub = AppState.addEventListener('change', (next) => { if (next === 'background') giveUp(LEFT_APP); });
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => { sub.remove(); deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined); };
  }, [running, giveUp]);
  useEffect(() => () => { phaseRef.current = 'idle'; remove(run.current.parts.map((p) => p.uri)); }, []);

  return {
    /** The language can be heard: Answer by speaking is on, and iOS recognizes it. */
    available: target.available,
    phase,
    /** Whole seconds left. */
    left,
    levels,
    start: () => {
      if (phaseRef.current !== 'idle' || !target.available) return;
      run.current = fresh();
      bars.current = FLAT;
      levels.value = FLAT;
      setLeft(TALK_SECONDS);
      setPhase('opening');
      void mic.current.start();
    },
    stop: end,
  };
}

export function remove(uris: readonly string[]): void {
  for (const uri of uris) {
    try {
      const f = new File(uri);
      if (f.exists) f.delete();
    } catch { /* already gone */ }
  }
}
