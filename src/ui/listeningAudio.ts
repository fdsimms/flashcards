import type { AudioMode } from 'expo-audio';
import { mutesInSilentMode } from './silentModePrefs';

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
 * (src/ui/silentModePrefs.ts). A function rather than a constant so each call reads the setting as it is.
 * A recording can't be made in a session that follows the silent switch (expo-audio refuses it), so a mode
 * that records sets `playsInSilentMode` itself (`useSelfRecording`).
 */
export function idleMode(): Partial<AudioMode> {
  return {
    playsInSilentMode: !mutesInSilentMode(),
    shouldPlayInBackground: false,
    interruptionMode: 'mixWithOthers',
  };
}
