import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { micHold } from '../../core/micHold';
import { sounding } from '../../core/sounding';
import { speakingErrorText } from '../../core/speaking';
import {
  CLOSE_MS, cleared, closedByItself, fixing, hearing, interrupted, listen, LISTEN_DELAY_MS, pause, replied, sending, sent, SOUND_START_MS, START,
  withEnding, withEnglish, type EnglishPhase, type HandsFree, type PauseReason,
} from '../../reader/handsFree';
import { hearLevel, hearWords, LEVEL_EVERY_MS, newTurn, turnNow, type SendAfter } from '../../reader/turnTaking';
import { useSpokenAnswer } from '../useSpokenAnswer';

const KEEP_AWAKE_TAG = 'situations-hands-free';
/** "Didn't hear anything": what iOS says after a long quiet, which here is only the owner thinking. */
const NOTHING_HEARD = speakingErrorText('no-speech');

/**
 * Hands-free Situations (src/reader/handsFree.ts): after their line has played, the microphone opens in the
 * scene's language and stays open while the owner talks and thinks. The line is sent once it has been quiet for
 * `sendAfter` (src/reader/turnTaking.ts: sounds count, so "um" keeps the turn), or by Send, and their reply plays
 * and the microphone opens again. Say it in English, held, listens in English and puts the word in [brackets]. The
 * screen stays awake while it runs, and it pauses when the app leaves the screen, since iOS opens no microphone
 * for an app in the background. `on` false stops it where it is: on again, it waits for Resume.
 */
export function useHandsFree({ on, speech, sendAfter, onSend, onFix, onTake }: {
  on: boolean;
  /** The scene's language as the recognizer takes it (th-TH). */
  speech: string;
  /** How long a quiet microphone waits before the line is sent. */
  sendAfter: SendAfter;
  /** Sends the owner's line, as typing it and tapping Send does; false when it wasn't sent. */
  onSend: (line: string) => boolean;
  /** The line goes in the box to be fixed and sent by hand. */
  onFix: (line: string) => void;
  /** What the microphone recorded, with the words heard in it ('' for none), each time it closes: the screen's to keep or delete. */
  onTake: (uri: string, heard: string) => void;
}) {
  const [state, setState] = useState<HandsFree>(START);
  const stateRef = useRef(state);
  stateRef.current = state;
  // What the microphone now open has heard, and what it says about whether the owner is still talking.
  const heard = useRef('');
  const ear = useRef(newTurn(0));
  const english = useRef('');
  // Say it in English is held (a ref for the recognizer's callbacks, state so the microphone reopens on letting go).
  const holdingEnglish = useRef(false);
  const [held, setHeld] = useState(false);
  // The finger came up, and the word is still being finished.
  const [letGo, setLetGo] = useState(false);
  // The English heard so far in this hold, shown in the line as it comes.
  const [word, setWord] = useState('');
  const hold = (on_: boolean) => { holdingEnglish.current = on_; setHeld(on_); setLetGo(false); setWord(''); };
  // English listening waits for the scene's microphone to have closed: the recognizer is shared, and a
  // session started before the old one's end arrives would take that end as its own.
  const englishWaiting = useRef(false);
  // The scene's microphone was closed by this hook (Pause, a fix, Say it in English), not by iOS.
  const closedOnPurpose = useRef(false);
  const latest = useRef({ onSend, onFix, onTake });
  latest.current = { onSend, onFix, onTake };

  const target = useSpokenAnswer(speech, {
    continuous: true,
    keepTake: true,
    // Comes before `listening` turns off, so the words heard are still this one's.
    onTake: (uri) => latest.current.onTake(uri, heard.current),
    onHeard: (text) => {
      if (holdingEnglish.current) return;
      if (text !== heard.current) ear.current = hearWords(ear.current, Date.now());
      heard.current = text;
      setState((s) => (s.step === 'listening' || s.step === 'sending' ? hearing(s, text) : s));
    },
    onLevel: (level) => { ear.current = hearLevel(ear.current, level, Date.now()); },
  });
  const inEnglish = useSpokenAnswer('en-US', {
    continuous: true,
    onHeard: (text) => { english.current = text; if (holdingEnglish.current) setWord(text.trim()); },
  });
  // The timers and listeners below outlive the render that set them.
  const mic = useRef(target);
  mic.current = target;
  const closeTarget = () => { if (mic.current.listening) closedOnPurpose.current = true; mic.current.cancel(); };

  // The microphone closed: for Say it in English, or by itself, when it opens again below with what was said kept.
  const openedAt = useRef(0);
  useEffect(() => {
    if (target.listening) { openedAt.current = Date.now(); return; }
    if (!openedAt.current) return;
    const openFor = Date.now() - openedAt.current;
    openedAt.current = 0;
    const onPurpose = closedOnPurpose.current;
    closedOnPurpose.current = false;
    if (englishWaiting.current && holdingEnglish.current) { englishWaiting.current = false; void inEnglish.start(); return; }
    if (onPurpose || holdingEnglish.current) return;
    setState((s) => (s.step === 'listening' ? closedByItself(s, openFor) : s));
  }, [target.listening]); // eslint-disable-line react-hooks/exhaustive-deps

  // Say it in English, let go: once its microphone has closed, the word goes in and the scene's opens again.
  const englishWas = useRef(false);
  // An English word just went in the line, which counts as something heard when the microphone opens again.
  const saidEnglish = useRef(false);
  useEffect(() => {
    if (inEnglish.listening) { englishWas.current = true; return; }
    if (!englishWas.current) return;
    englishWas.current = false;
    hold(false);
    const word = english.current;
    english.current = '';
    saidEnglish.current = !!word.trim();
    setState((s) => (s.step === 'listening' ? withEnglish(s, word) : s));
  }, [inEnglish.listening]); // eslint-disable-line react-hooks/exhaustive-deps

  // Listening: the scene's microphone opens, a beat after whatever played.
  useEffect(() => {
    if (!on || state.step !== 'listening' || target.listening || held) return;
    const t = setTimeout(() => { heard.current = ''; void mic.current.start(); }, LISTEN_DELAY_MS);
    return () => clearTimeout(t);
  }, [on, state.step, held, target.listening]);

  const stopAll = useCallback(() => {
    closeTarget();
    inEnglish.cancel();
    englishWaiting.current = false;
    hold(false);
  }, [inEnglish]); // eslint-disable-line react-hooks/exhaustive-deps

  const pauseFor = useCallback((reason: PauseReason) => {
    stopAll();
    setState((s) => pause(s, reason));
  }, [stopAll]);

  // Whether the turn is over, asked as often as the microphone's loudness comes. The wait begins again with each
  // turn and after an English word, but not when iOS closed the microphone and it's opening again.
  useEffect(() => {
    if (!on || state.step !== 'listening' || held) return;
    ear.current = newTurn(Date.now(), ear.current);
    if (saidEnglish.current) ear.current = hearWords(ear.current, Date.now());
    saidEnglish.current = false;
    const t = setInterval(() => {
      const s = stateRef.current;
      if (s.step !== 'listening') return;
      const turn = turnNow(ear.current, Date.now(), { line: s.line, sendAfter });
      if (turn === 'send') setState(sending);
      else if (turn === 'rest') pauseFor('silent');
      else setState((x) => withEnding(x, turn === 'ending'));
    }, LEVEL_EVERY_MS);
    return () => clearInterval(t);
  }, [on, state.step, held, sendAfter]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sending: the microphone is asked to finish, which can still change the last words, and the line goes once it has
  // closed (its recording has come by then), or after `CLOSE_MS` if it doesn't.
  useEffect(() => {
    if (!on || state.step !== 'sending') return;
    const send = () => {
      const { line } = stateRef.current;
      if (latest.current.onSend(line)) { setState((s) => (s.step === 'sending' ? sent(s) : s)); return; }
      // Not sent (their reply is still coming, or the conversation is too long): the line goes in the box.
      latest.current.onFix(line);
      setState(fixing);
    };
    // Asked even when it isn't listening yet, so one about to open doesn't.
    mic.current.stop();
    if (!target.listening) { send(); return; }
    const t = setTimeout(() => { closeTarget(); send(); }, CLOSE_MS);
    return () => clearTimeout(t);
  }, [on, state.step, target.listening]); // eslint-disable-line react-hooks/exhaustive-deps

  // Their line: once it has sounded and gone quiet (or never started), the microphone opens.
  useEffect(() => {
    if (!on || state.step !== 'theirs') return;
    let began = sounding.quietSince() === null;
    const check = () => {
      if (sounding.quietSince() === null) { began = true; return; }
      if (began) setState((s) => (s.step === 'theirs' ? listen(s) : s));
    };
    const unsubscribe = sounding.subscribe(check);
    const fallback = setTimeout(() => { if (!began) setState((s) => (s.step === 'theirs' ? listen(s) : s)); }, SOUND_START_MS);
    return () => { unsubscribe(); clearTimeout(fallback); };
  }, [on, state.step]);

  // A sound while listening (a line's play button): the microphone closes so it doesn't hear it, and opens
  // again once the sound is over, keeping what was said before. It's told before the sound starts (micHold),
  // which closes an open microphone; one that opened during the sound's wake is closed as the sound begins.
  useEffect(() => {
    if (!on || state.step !== 'listening') return;
    const coming = micHold.subscribe(() => { if (!holdingEnglish.current) setState(interrupted); });
    const began = sounding.subscribe(() => {
      if (sounding.quietSince() !== null || holdingEnglish.current) return;
      closeTarget();
      setState(interrupted);
    });
    return () => { coming(); began(); };
  }, [on, state.step]); // eslint-disable-line react-hooks/exhaustive-deps

  // The app went to the background: iOS won't open a microphone there. (Not 'inactive', which the
  // microphone's own permission alert and Control Center cause.)
  useEffect(() => {
    if (!on) return;
    const sub = AppState.addEventListener('change', (next) => { if (next === 'background') pauseFor('away'); });
    return () => sub.remove();
  }, [on, pauseFor]);

  // The screen stays awake while the loop runs.
  useEffect(() => {
    if (!on) return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => { deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined); };
  }, [on]);

  // Turned off (Finish, or the conversation over): nothing stays listening, and nothing listens again by itself
  // if it comes back on (the feedback failed), until Resume.
  useEffect(() => { if (!on) pauseFor('tapped'); }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopAll(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const problem = target.problem === NOTHING_HEARD ? null : target.problem;
  const englishPhase: EnglishPhase | null = !held ? null : letGo ? 'finishing' : inEnglish.open ? 'live' : 'ready';
  return {
    state,
    englishPhase,
    englishWord: held ? word : '',
    sendAfter,
    /** The scene's language can be heard (Answer by speaking on, its locale on the phone): hands-free can run. */
    available: target.available,
    problem: problem ?? inEnglish.problem,
    /** The first line is the owner's: the microphone opens now, unless it was paused while the scene was set. */
    begin: () => setState((s) => (s.step === 'paused' ? s : listen(s))),
    /** The first line is handed to the other person after all: the microphone closes, and their line is awaited. */
    handOver: () => { stopAll(); setState(sent); },
    /** Their reply arrived (and is being played): the microphone opens once it's done. */
    replied: () => setState((s) => replied(s)),
    /** A line was sent (by the loop, or typed after a fix): their reply is awaited. */
    sent: () => setState((s) => (s.step === 'waiting' ? s : sent(s))),
    /** Sending failed: the loop waits for the owner, whose line is back in the box. */
    failed: () => { stopAll(); setState(fixing); },
    pause: () => pauseFor('tapped'),
    resume: () => { stopAll(); setState(listen); },
    /** Send: the line is finished, without waiting out the quiet. */
    send: () => setState(sending),
    /** A tap on the line: it goes in the box to be fixed. */
    fix: () => {
      const s = stateRef.current;
      if ((s.step !== 'listening' && s.step !== 'paused') || !s.line) return;
      stopAll();
      latest.current.onFix(s.line);
      setState(fixing);
    },
    /** Clear: the line heard so far is thrown out, and a microphone that's open opens again, since its words would come back. */
    clear: () => {
      if (holdingEnglish.current) return;
      heard.current = '';
      ear.current = newTurn(Date.now(), ear.current);
      if (mic.current.listening) closeTarget();
      setState(cleared);
    },
    englishStart: () => {
      if (!on || !inEnglish.available || stateRef.current.step !== 'listening') return;
      hold(true);
      english.current = '';
      setState((s) => withEnding(s, false));
      if (mic.current.listening) { englishWaiting.current = true; closeTarget(); } else void inEnglish.start();
    },
    englishEnd: () => {
      if (!holdingEnglish.current) return;
      setLetGo(true);
      inEnglish.stop();
      // Let go before English listening began (a quick tap, or still waiting): nothing to put in, so the scene's microphone opens again.
      if (!inEnglish.listening) { englishWaiting.current = false; hold(false); setState((s) => (s.step === 'listening' ? withEnglish(s, '') : s)); }
    },
    englishAvailable: inEnglish.available,
  };
}
