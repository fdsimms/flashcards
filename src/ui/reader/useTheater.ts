import { useCallback, useEffect, useRef, useState } from 'react';
import * as ScreenOrientation from 'expo-screen-orientation';
import { Accelerometer } from 'expo-sensors';
import { START_TURN, turnStep } from '../../core/theaterTurn';

const SAMPLE_MS = 250;

/**
 * Watch's theater mode (docs/read-and-listen/architecture.md, "Videos"): whether it is on, and the
 * phone's rotation with it. The app is portrait everywhere else (the `expo-screen-orientation` plugin
 * in app.json starts it locked), so entering turns the phone to landscape and leaving locks it back
 * upright. The lock stays on landscape while it's on, so holding the phone upright again is read from
 * the accelerometer (`turnStep`) and leaves too. Leaving the screen while it's on locks it back too,
 * or the next screen would stay sideways.
 */
export function useTheater() {
  const [on, setOn] = useState(false);
  const onRef = useRef(false);

  const lock = useCallback((lockTo: ScreenOrientation.OrientationLock) => {
    // A refused lock (iOS 27 lets the system decline one) leaves the layout as it was: nothing to report to a person.
    void ScreenOrientation.lockAsync(lockTo).catch(() => undefined);
  }, []);

  const enter = useCallback(() => {
    onRef.current = true;
    setOn(true);
    lock(ScreenOrientation.OrientationLock.LANDSCAPE);
  }, [lock]);

  const exit = useCallback(() => {
    onRef.current = false;
    setOn(false);
    lock(ScreenOrientation.OrientationLock.PORTRAIT_UP);
  }, [lock]);

  useEffect(() => {
    if (!on) return undefined;
    let state = START_TURN;
    Accelerometer.setUpdateInterval(SAMPLE_MS);
    const sub = Accelerometer.addListener(({ x, y }) => {
      const next = turnStep(state, x, y);
      state = next.state;
      if (next.leave) exit();
    });
    return () => sub.remove();
  }, [on, exit]);

  useEffect(() => () => {
    if (onRef.current) lock(ScreenOrientation.OrientationLock.PORTRAIT_UP);
  }, [lock]);

  return { on, enter, exit };
}
