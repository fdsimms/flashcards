import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { addOutputListener, audioOutput, type AudioOutput } from '../../modules/audio-route';
import { STRIP_SHOWN_MS, tooLoud, volumeMoved, type WarnAbove } from '../core/volumeWarning';

/** How often the volume is read again while it's too loud, in case iOS stopped reporting its changes. */
const POLL_MS = 1000;

/**
 * The system volume while it's too loud for cards to play on their own (`tooLoud`, src/core/volumeWarning.ts),
 * else null. It follows the volume buttons and headphones going in or out (modules/audio-route), and is
 * null with the warning off or closed, and in a build that can't read the volume.
 *
 * It's also null once the person has moved the volume since Review opened (they chose it, so there's
 * nothing to warn about), and after `STRIP_SHOWN_MS` of showing, which counts as closing it.
 *
 * iOS reports volume changes only while the app's audio session is active, and expo-audio can end it after a
 * sound, so while it's too loud the volume is also read once a second: that's when the strip has to go as the
 * volume comes down.
 */
export function useLoudVolume(warnAbove: WarnAbove, closed: boolean): number | null {
  const on = warnAbove !== null && !closed;
  const [output, setOutput] = useState<AudioOutput | null>(() => (on ? audioOutput() : null));
  // The volume at the last reading, and whether it has moved since Review opened. Every reading goes
  // through `read`, so the polling and the volume buttons both count.
  const lastVolume = useRef<number | null>(output?.volume ?? null);
  const [adjusted, setAdjusted] = useState(false);
  const [expired, setExpired] = useState(false);
  const read = (next: AudioOutput | null) => {
    if (next) {
      if (lastVolume.current !== null && volumeMoved(lastVolume.current, next.volume)) setAdjusted(true);
      lastVolume.current = next.volume;
    }
    setOutput(next);
  };
  useEffect(() => {
    if (!on) { setOutput(null); return; }
    read(audioOutput());
    const sub = addOutputListener(read);
    const app = AppState.addEventListener('change', (state) => { if (state === 'active') read(audioOutput()); });
    return () => { sub.remove(); app.remove(); };
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  const loud = tooLoud({ warnAbove, output, closed: closed || adjusted || expired });
  useEffect(() => {
    if (!loud) return;
    const id = setTimeout(() => setExpired(true), STRIP_SHOWN_MS);
    return () => clearTimeout(id);
  }, [loud]);
  useEffect(() => {
    if (!loud) return;
    const id = setInterval(() => read(audioOutput()), POLL_MS);
    return () => clearInterval(id);
  }, [loud]); // eslint-disable-line react-hooks/exhaustive-deps
  return loud && output ? output.volume : null;
}
