import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';

/**
 * Settings, Voices, "Mute in Silent Mode": the phone's own setting, kept in the Keychain like Quiet
 * mode's, so it stays out of a backup and never reaches Anki. Off by default, since card audio playing
 * with the silent switch on is what made play buttons work at all (`.claude/rules/screens.md`, Audio).
 * On, the app's audio session when nothing is listening (`idleMode`, src/ui/listeningAudio.ts) lets iOS
 * mute it in Silent Mode: recordings, the iPhone voice and a card page's sounds alike. Read & Listen's
 * listening session ignores it, since opening the reader is asking to hear it.
 */

const KEY = 'audio.muteInSilentMode';

let current: boolean | undefined;
const listeners = new Set<(on: boolean) => void>();

/** Whether it's on, as last read or saved; off until the Keychain has been read. */
export function mutesInSilentMode(): boolean {
  return current ?? false;
}

export async function loadMuteInSilentMode(): Promise<boolean> {
  if (current === undefined) current = (await SecureStore.getItemAsync(KEY).catch(() => null)) === '1';
  return current;
}

/** Turns it on or off and tells every screen showing it. A Keychain that won't take it only loses it at the next launch. */
export function saveMuteInSilentMode(on: boolean): void {
  current = on;
  for (const l of listeners) l(on);
  (on ? SecureStore.setItemAsync(KEY, '1') : SecureStore.deleteItemAsync(KEY)).catch(() => undefined);
}

/** The setting as it is now, following every save. */
export function useMuteInSilentMode(): boolean {
  const [on, setOn] = useState(mutesInSilentMode());
  useEffect(() => {
    let live = true;
    loadMuteInSilentMode().then((v) => { if (live) setOn(v); });
    listeners.add(setOn);
    return () => { live = false; listeners.delete(setOn); };
  }, []);
  return on;
}
