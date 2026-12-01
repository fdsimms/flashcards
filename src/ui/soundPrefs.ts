import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { DEFAULT_WARN_ABOVE, parseWarnAbove, type WarnAbove } from '../core/volumeWarning';

/**
 * Settings, Voices' sound settings, the phone's own, kept in the Keychain like Quiet mode's so they stay
 * out of a backup and never reach Anki:
 * - Mute in Silent Mode, off by default, since card audio playing with the silent switch on is what made
 *   play buttons work at all (`.claude/rules/screens.md`, Audio). On, the app's audio session when nothing
 *   is listening (`idleMode`, src/ui/listeningAudio.ts) lets iOS mute it in Silent Mode: recordings, the
 *   iPhone voice and a card page's sounds alike. Read & Listen's listening session ignores it, since
 *   opening the reader is asking to hear it.
 * - The volume Review warns above (src/core/volumeWarning.ts), half by default.
 */

export interface SoundPrefs {
  muteInSilentMode: boolean;
  warnAbove: WarnAbove;
}

const KEY = 'audio.prefs';
const DEFAULTS: SoundPrefs = { muteInSilentMode: false, warnAbove: DEFAULT_WARN_ABOVE };

let current: SoundPrefs | undefined;
const listeners = new Set<(prefs: SoundPrefs) => void>();

function parse(text: string | null): SoundPrefs {
  try {
    const saved = text ? JSON.parse(text) : {};
    return { muteInSilentMode: saved.muteInSilentMode === true, warnAbove: parseWarnAbove(saved.warnAbove) };
  } catch {
    return DEFAULTS;
  }
}

/** Whether Mute in Silent Mode is on, as last read or saved; off until the Keychain has been read. */
export function mutesInSilentMode(): boolean {
  return (current ?? DEFAULTS).muteInSilentMode;
}

export async function loadSoundPrefs(): Promise<SoundPrefs> {
  if (current === undefined) current = parse(await SecureStore.getItemAsync(KEY).catch(() => null));
  return current;
}

/** Changes one or both and tells every screen showing them. A Keychain that won't take it only loses it at the next launch. */
export function saveSoundPrefs(change: Partial<SoundPrefs>): void {
  const next = { ...(current ?? DEFAULTS), ...change };
  current = next;
  for (const l of listeners) l(next);
  SecureStore.setItemAsync(KEY, JSON.stringify(next)).catch(() => undefined);
}

/** The settings as they are now, following every save; the defaults until the Keychain has been read. */
export function useSoundPrefs(): SoundPrefs {
  const [prefs, setPrefs] = useState(current ?? DEFAULTS);
  useEffect(() => {
    let live = true;
    loadSoundPrefs().then((p) => { if (live) setPrefs(p); });
    listeners.add(setPrefs);
    return () => { live = false; listeners.delete(setPrefs); };
  }, []);
  return prefs;
}
