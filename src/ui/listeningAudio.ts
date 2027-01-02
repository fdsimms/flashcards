import { setAudioModeAsync, type AudioMode } from 'expo-audio';
import { createSessionHold } from '../reader/sessionHold';
import { mutesInSilentMode } from './soundPrefs';

/**
 * The audio session while Read & Listen or an audio lesson is open. 'doNotMix' pauses whatever else is
 * playing (a podcast) and makes Franki the app on the lock screen's Now Playing controls; with the
 * default mixing, the other app keeps playing and keeps those controls.
 */
export const LISTENING_MODE: Partial<AudioMode> = {
  playsInSilentMode: true,
  shouldPlayInBackground: true,
  interruptionMode: 'doNotMix',
};

/**
 * The audio session when nothing is listening (card audio, play buttons, the iPhone voice): it mixes with
 * other apps, and plays in Silent Mode unless Settings, Voices, Mute in Silent Mode is on
 * (src/ui/soundPrefs.ts). A function rather than a constant so each call reads the setting as it is, and so that it can answer
 * with a listener's mode while there is one (`listen`).
 * A recording can't be made in a session that follows the silent switch (expo-audio refuses it), so a mode
 * that records sets `playsInSilentMode` itself (`useSelfRecording`).
 */
export function idleMode(): Partial<AudioMode> {
  return session.mode(() => ({
    playsInSilentMode: !mutesInSilentMode(),
    shouldPlayInBackground: false,
    interruptionMode: 'mixWithOthers',
  }));
}

const session = createSessionHold<Partial<AudioMode>>();

/**
 * Sets a listener's session and keeps it: until `stopListening`, `idleMode` answers with it, so a card
 * reviewed or a word played meanwhile doesn't switch off playing in the background.
 */
export function listen(mode: () => Partial<AudioMode> = () => LISTENING_MODE) {
  session.hold(mode);
  return setAudioModeAsync(mode()).catch(() => undefined);
}

/** Nothing is listened to anymore. Set `idleMode()` after it where the session should change now. */
export const stopListening = session.release;

/**
 * Sets the idle session (`idleMode`) before a sound a player starts on its own: a native player doesn't set the
 * session, so whatever was set last decides whether it's heard with the silent switch on (the reader's session
 * plays in Silent Mode, a notification or call can end the session). Review's `useReviewSound` does the same before each sound.
 */
export const startIdleSession = () => setAudioModeAsync(idleMode()).catch(() => undefined);
