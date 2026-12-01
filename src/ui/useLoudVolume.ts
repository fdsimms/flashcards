import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { addOutputListener, audioOutput, type AudioOutput } from '../../modules/audio-route';
import { tooLoud, type WarnAbove } from '../core/volumeWarning';

/** How often the volume is read again while it's too loud, in case iOS stopped reporting its changes. */
const POLL_MS = 1000;

/**
 * The system volume while it's too loud for cards to play on their own (`tooLoud`, src/core/volumeWarning.ts),
 * else null. It follows the volume buttons and headphones going in or out (modules/audio-route), and is
 * null with the warning off or closed, and in a build that can't read the volume.
 *
 * iOS reports volume changes only while the app's audio session is active, and expo-audio can end it after a
 * sound, so while it's too loud the volume is also read once a second: that's when the strip has to go as the
 * volume comes down.
 */
export function useLoudVolume(warnAbove: WarnAbove, closed: boolean): number | null {
  const on = warnAbove !== null && !closed;
  const [output, setOutput] = useState<AudioOutput | null>(() => (on ? audioOutput() : null));
  useEffect(() => {
    if (!on) { setOutput(null); return; }
    setOutput(audioOutput());
    const sub = addOutputListener(setOutput);
    const app = AppState.addEventListener('change', (state) => { if (state === 'active') setOutput(audioOutput()); });
    return () => { sub.remove(); app.remove(); };
  }, [on]);
  const loud = tooLoud({ warnAbove, output, closed });
  useEffect(() => {
    if (!loud) return;
    const id = setInterval(() => setOutput(audioOutput()), POLL_MS);
    return () => clearInterval(id);
  }, [loud]);
  return loud && output ? output.volume : null;
}
