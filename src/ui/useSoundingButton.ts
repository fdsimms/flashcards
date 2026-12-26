import type { AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { playerTracker, sounding } from '../core/sounding';
import { haptic } from './haptics';
import { useLasting } from './useLasting';

/** What a play button does when it's pressed. One whose sound may have to be fetched first returns a promise that settles once it starts (`soundStarted` for a streamed one), and the button shows a spinner until then. */
export type PlaySound = () => void | Promise<unknown>;

/**
 * For a play button: `playing` is true while the sound this button started is going, and `tap`
 * stops it then, else presses the button and runs `onPlay`. The button shows pause.fill while
 * `playing`, and a spinner while `loading`: the audio is being fetched, and another tap waits for it.
 * What reports the sound is `speechTracking`, and `trackPlayer` with `playTracked`.
 */
export function useSoundingButton() {
  const id = useRef({}).current;
  const playing = useSyncExternalStore(sounding.subscribe, () => sounding.playing(id));
  const loading = useSyncExternalStore(sounding.subscribe, () => sounding.loading(id));
  const tap = useCallback((onPlay: PlaySound) => {
    haptic.tap();
    if (sounding.playing(id)) { sounding.stop(); return; }
    if (sounding.fetching(id)) return;
    sounding.press(id);
    const started = onPlay();
    if (started) sounding.awaits(id, started);
  }, [id]);
  return { playing, loading, tap };
}

/** The longest `soundStarted` waits: past it the button is a play button again, to tap once more. */
const START_WAIT_MS = 15_000;
const START_CHECK_MS = 250;

/**
 * Settles once `player`, just told to play audio it streams from the server, is heard, or won't be: it was
 * paused first, its audio failed to load, or nothing came in `START_WAIT_MS`. A `PlaySound` returns it.
 */
export function soundStarted(player: AudioPlayer): Promise<void> {
  return new Promise((resolve) => {
    const since = Date.now();
    const done = () => { clearInterval(timer); try { sub.remove(); } catch { /* released */ } resolve(); };
    const sub = player.addListener('playbackStatusUpdate', (status) => { if (status.playing || status.error) done(); });
    const calledOff = () => { try { return player.paused; } catch { return true; /* released */ } };
    const timer = setInterval(() => { if (calledOff() || Date.now() - since >= START_WAIT_MS) done(); }, START_CHECK_MS);
  });
}

/**
 * For a sound a screen starts by itself (a question's line as it comes up), which no button was pressed for:
 * `wait` is given what settles once it starts, and `loading` is true while that takes long enough to show.
 */
export function useSoundWait() {
  const latest = useRef(0);
  const [waiting, setWaiting] = useState(false);
  const wait = useCallback((started: Promise<unknown>) => {
    const mine = ++latest.current;
    setWaiting(true);
    const done = () => { if (mine === latest.current) setWaiting(false); };
    started.then(done, done);
  }, []);
  return { loading: useLasting(waiting), wait };
}

/** Speech.speak's options with callbacks that report the voice reading to `sounding`, for the pause button. */
export function speechTracking<T extends object>(options: T): T & Pick<Speech.SpeechOptions, 'onStart' | 'onDone' | 'onStopped' | 'onError'> {
  let token = 0;
  const end = () => sounding.end(token);
  return {
    ...options,
    onStart: () => { token = sounding.begin(() => { Speech.stop().catch(() => {}); }); },
    onDone: end,
    onStopped: end,
    onError: end,
  };
}

const trackers = new WeakMap<AudioPlayer, ReturnType<typeof playerTracker>>();

/** Reports `player`'s playing and finishing to `sounding`, for the pause button. Returns the listener's remover. Play it with `playTracked`. */
export function trackPlayer(player: AudioPlayer): () => void {
  const tracker = playerTracker(sounding, () => { try { player.pause(); } catch { /* released */ } });
  trackers.set(player, tracker);
  const sub = player.addListener('playbackStatusUpdate', (status) => tracker.status(status));
  return () => { sub.remove(); trackers.delete(player); tracker.end(); };
}

/** `player.play()` for a player given to `trackPlayer`: it counts as sounding from now, not from its first report. */
export function playTracked(player: AudioPlayer): void {
  trackers.get(player)?.asked();
  player.play();
}

/** Resolves when what's playing reaches its end. Never when it's paused first: what was to come after it isn't wanted then. */
export const playedThrough = (player: AudioPlayer) => new Promise<void>((resolve) => {
  const sub = player.addListener('playbackStatusUpdate', (status) => {
    if (!status.didJustFinish) return;
    sub.remove();
    resolve();
  });
});

/** `trackPlayer` for a player from `useAudioPlayer`. */
export function useTrackedPlayer(player: AudioPlayer) {
  useEffect(() => trackPlayer(player), [player]);
}
