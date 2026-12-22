import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { countedSeconds, setRunning, stopped } from '../../reader/activeTime';

/**
 * Time a video's or an episode's transcript was read: it was in front of the learner and nothing was playing.
 * What played is counted as listening (useHeardTime), so the two never count the same minute. Returns the
 * seconds so far.
 */
export function useReadingTime(playing: boolean): () => number {
  const watch = useRef(stopped());
  useEffect(() => {
    const set = (on: boolean) => { watch.current = setRunning(watch.current, on, Date.now()); };
    set(!playing && AppState.currentState === 'active');
    if (playing) return;
    const sub = AppState.addEventListener('change', (s) => set(s === 'active'));
    return () => sub.remove();
  }, [playing]);
  return () => countedSeconds(watch.current, Date.now());
}
