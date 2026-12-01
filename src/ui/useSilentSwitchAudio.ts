import { setAudioModeAsync } from 'expo-audio';
import { useEffect } from 'react';

/**
 * Card audio plays with the ring/silent switch on: it only ever plays because you opened a card
 * with audio or pressed Play (and by the reader, which also plays in the background while it's
 * open: src/ui/reader/Reader.tsx). iOS mutes an app's audio in silent mode unless it asks for this,
 * which silenced recordings, text-to-speech and the play buttons on template cards alike.
 */
export function useSilentSwitchAudio() {
  useEffect(() => { setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined); }, []);
}
