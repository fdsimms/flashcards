import { setAudioModeAsync, type AudioMode } from 'expo-audio';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supportsOnDevice } from '../../modules/speech-on-device';
import { micHold } from '../core/micHold';
import { bestHeard, canListen, joinSegments, recognitionLocale, saidText, speakingErrorText } from '../core/speaking';
import { LEVEL_EVERY_MS } from '../reader/turnTaking';
import { useApp } from './AppContext';
import { useOffline } from './connection';
import { haptic } from './haptics';
import { idleMode } from './listeningAudio';

/** The locales iOS can recognize, read once. */
let locales: Promise<string[]> | null = null;
export const supportedLocales = () => {
  locales ??= ExpoSpeechRecognitionModule.getSupportedLocales({}).then((r) => r.locales).catch(() => []);
  return locales;
};

/** A minute at the microphone's own rate, in 32-bit samples, is over 10 MB. At this one it's 2, and a voice sounds the same. */
const SMALL_TAKE = { outputSampleRate: 16000, outputEncoding: 'pcmFormatInt16' } as const;

/** Which hook started the recognizer: there's one recognizer, and every hook hears its events. */
let owner = 0;
let nextId = 1;

/** The audio session the app keeps when it isn't listening (`idleMode`), with recording off. Read at each call, for Mute in Silent Mode. */
const playback = (): Partial<AudioMode> => ({ ...idleMode(), allowsRecording: false });

/**
 * Answer by speaking (src/core/speaking.ts) for one place on a screen: whether it's on (Settings,
 * Speaking) and the language can be heard (offline, on the phone: `canListen`), `start` and `stop`, what's been heard so far, and a
 * message when something went wrong. `onHeard` gets the text as it comes, and again once it's
 * final (the guess closest to `expected`, when there is one). Recognition stops by itself on a
 * pause; the audio session goes back to playback as soon as it does.
 */
export function useSpokenAnswer(speechTag: string | undefined, opts: {
  onHeard: (text: string, final: boolean) => void;
  /**
   * Called once listening has ended and the audio session is back to playback, with what was said (`saidText`), for a
   * screen that goes on by itself then. Not called after `cancel`, or when nothing was heard, which sets `problem`.
   */
  onSaid?: (text: string) => void;
  expected?: string | readonly string[];
  /** Called before listening starts, so the screen can stop its own audio. */
  onBeforeListen?: () => void;
  /** Runs until stopped (hold to talk) rather than stopping on a pause. */
  continuous?: boolean;
  /** The screen's own audio mode, put back once listening stops (the reader's plays in the background). */
  mode?: Partial<AudioMode>;
  /**
   * Also keep what was said as a file (Review's Record yourself take, made by the same microphone
   * session so a second recorder never opens it). `onTake` gets the file once listening ends; it is
   * the screen's to adopt or delete. 'small': at `SMALL_TAKE`'s size, for one kept for weeks.
   */
  keepTake?: boolean | 'small';
  onTake?: (uri: string) => void;
  /** Hands-free: how loud the microphone is, -2 to 10, every `LEVEL_EVERY_MS` while it listens (turnTaking.ts). */
  onLevel?: (level: number) => void;
}) {
  // The setting is read from the app's repo, so a Read & Listen screen needn't be handed one.
  const { repo } = useApp();
  const id = useRef(0);
  if (!id.current) id.current = nextId++;
  const [on, setOn] = useState(false);
  const [canHear, setCanHear] = useState<string[]>([]);
  const offline = useOffline();
  const [listening, setListening] = useState(false);
  // The microphone is capturing: `listening` turns on a moment before it does, and words said then are lost.
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const latest = useRef(opts);
  latest.current = opts;
  // A stop that comes while permission is still being asked (a hold let go at once): start doesn't go on.
  const stopAsked = useRef(false);
  // Permission is being asked: a second tap in that wait would start the recognizer twice (`listening` is still false).
  const starting = useRef(false);
  // Cancelled on purpose (the card changed): a result that still arrives belongs to the old card, so it's dropped.
  const cancelled = useRef(false);
  // Hold to talk: what was said before a pause (iOS starts a new transcript after one) and the segment now being heard.
  const segments = useRef({ done: '', last: '', final: false, at: 0 });
  // Whether the listening now running was started with a file to keep (`keepTake` can change while it runs).
  const keeping = useRef(false);
  // Says the microphone now open has closed and the session is back, for a sound waiting to play (micHold).
  const shut = useRef<() => void>(() => undefined);

  useEffect(() => {
    let live = true;
    repo.answerBySpeaking().then(async (enabled) => {
      if (!live) return;
      if (enabled) {
        const found = await supportedLocales();
        if (!live) return;
        setCanHear(found);
      }
      setOn(enabled);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [repo, speechTag]);

  // Worked out from the list each render, so the first card in another language already knows whether it can be heard.
  const locale = useMemo(() => (on ? recognitionLocale(speechTag, canHear) : undefined), [on, speechTag, canHear]);
  // What the listening now running has heard, for `onSaid`.
  const said = useRef<{ final: string; interim: string; error?: string }>({ final: '', interim: '' });

  const mine = () => owner === id.current;
  useSpeechRecognitionEvent('result', (e) => {
    if (!mine() || cancelled.current) return;
    const guesses = e.results.map((r) => r.transcript);
    const heard = e.isFinal ? bestHeard(guesses, latest.current.expected, speechTag) : guesses[0]?.trim() ?? '';
    const kept = e.isFinal ? heard : bestHeard(guesses, latest.current.expected, speechTag);
    if (kept) said.current = { ...said.current, [e.isFinal ? 'final' : 'interim']: kept };
    if (!latest.current.continuous) { latest.current.onHeard(heard, e.isFinal); return; }
    const was = segments.current, at = Date.now(), joined = joinSegments(was.done, was.last, heard, was.final, at - was.at);
    // An empty result says nothing about the segment before it, which stays as it was.
    segments.current = { done: joined.done, last: joined.last, ...(heard ? { final: e.isFinal, at } : { final: was.final, at: was.at }) };
    latest.current.onHeard(joined.text, e.isFinal);
  });
  useSpeechRecognitionEvent('volumechange', (e) => { if (mine()) latest.current.onLevel?.(e.value); });
  useSpeechRecognitionEvent('error', (e) => {
    if (!mine()) return;
    said.current = { ...said.current, error: e.error };
    const text = speakingErrorText(e.error);
    if (text) setProblem(text);
  });
  // The saved audio is ready once capturing ends, before 'end'. Cancelled on purpose still hands it over:
  // the screen decides by what the take was made for, not by whether the text was wanted.
  useSpeechRecognitionEvent('audioend', (e) => {
    if (!mine() || !keeping.current || !e.uri) return;
    latest.current.onTake?.(e.uri);
  });
  useSpeechRecognitionEvent('audiostart', () => { if (mine()) setOpen(true); });
  useSpeechRecognitionEvent('end', () => {
    if (!mine()) return;
    owner = 0;
    setListening(false);
    setOpen(false);
    const text = saidText(said.current);
    const { error } = said.current;
    const back = setAudioModeAsync({ ...playback(), ...latest.current.mode }).catch(() => undefined);
    void back.then(shut.current);
    if (!latest.current.onSaid || cancelled.current) return;
    if (!text) { if (!error) setProblem(speakingErrorText('no-speech') ?? null); return; }
    // "Didn't hear anything" can come after words that were heard.
    setProblem(null);
    // Cancelled, or listening again, in the meantime: this one is no longer wanted.
    void back.then(() => { if (!cancelled.current && !starting.current && owner === 0) latest.current.onSaid?.(text); });
  });
  // Leaving the screen mid-sentence stops the recognizer it started. This hook's 'end' listener is gone
  // by then, so the audio session is put back here: left allowing recording, it holds Bluetooth
  // headphones in call quality.
  useEffect(() => () => {
    if (owner !== id.current) return;
    owner = 0;
    ExpoSpeechRecognitionModule.abort();
    void setAudioModeAsync({ ...playback(), ...latest.current.mode }).catch(() => undefined).then(shut.current);
  }, []);

  const start = useCallback(async () => {
    if (!locale || listening || starting.current) return;
    starting.current = true;
    stopAsked.current = false;
    cancelled.current = false;
    segments.current = { done: '', last: '', final: false, at: 0 };
    said.current = { final: '', interim: '' };
    setProblem(null);
    let permission: { granted: boolean } | null;
    try {
      permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync().catch(() => null);
    } finally {
      starting.current = false;
    }
    if (!permission?.granted) {
      setProblem(speakingErrorText('not-allowed') ?? null);
      return;
    }
    if (stopAsked.current) return;
    latest.current.onBeforeListen?.();
    haptic.tap();
    owner = id.current;
    keeping.current = !!latest.current.keepTake && !!latest.current.onTake;
    setListening(true);
    setOpen(false);
    // A sound about to play closes it, as `cancel` does.
    shut.current = micHold.opened(() => { cancelled.current = true; ExpoSpeechRecognitionModule.abort(); });
    ExpoSpeechRecognitionModule.start({
      recordingOptions: keeping.current ? { persist: true, ...(latest.current.keepTake === 'small' ? SMALL_TAKE : {}) } : undefined,
      lang: locale,
      interimResults: true,
      maxAlternatives: 5,
      // Kept on the phone where iOS can for this language; otherwise iOS uses Apple's servers.
      requiresOnDeviceRecognition: true,
      continuous: !!latest.current.continuous,
      addsPunctuation: false,
      // Left to itself it opens the microphone in iOS's measurement mode, which turns off the boost a phone gives a
      // voice: a take came out too quiet to hear, and expo-audio, which sets no mode, can leave playback in it after.
      iosCategory: { category: 'playAndRecord', categoryOptions: ['defaultToSpeaker', 'allowBluetooth'], mode: 'default' },
      volumeChangeEventOptions: latest.current.onLevel ? { enabled: true, intervalMillis: LEVEL_EVERY_MS } : undefined,
    });
  }, [locale, listening]);

  const stop = useCallback(() => { stopAsked.current = true; if (mine()) ExpoSpeechRecognitionModule.stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const cancel = useCallback(() => { stopAsked.current = true; cancelled.current = true; if (mine()) ExpoSpeechRecognitionModule.abort(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Read when it's asked (cheap, and no permission): only offline does it matter.
  const onDevice = offline && locale ? supportsOnDevice(locale) : null;
  return { available: canListen({ on, locale, offline, onDevice }), listening, open, problem, start, stop, cancel, clearProblem: () => setProblem(null) };
}
