import React, { createContext, useContext, useMemo, useRef } from 'react';
import { haptic } from './haptics';

/**
 * While Quiet mode is on (src/core/quietMode.ts), Review plays nothing, so each of its play buttons draws as a
 * crossed-out speaker that opens Quiet mode's choices: a tap is never dropped without a word. Review provides it;
 * a button asks `useQuietPlay`, which is null everywhere else, where sound plays as usual. A new play button
 * that can sit on a review card asks it too.
 */
const QuietPlayContext = createContext<(() => void) | null>(null);

export const QUIET_ICON = 'speaker.slash.fill';
export const QUIET_PLAY_LABEL = 'Quiet mode is on. Change it';

export function QuietPlayProvider({ active, onChoose, children }: { active: boolean; onChoose: () => void; children: React.ReactNode }) {
  // One function for the screen's life, so the buttons don't draw again each time Review does.
  const latest = useRef(onChoose);
  latest.current = onChoose;
  const open = useMemo(() => () => { haptic.tap(); latest.current(); }, []);
  return <QuietPlayContext.Provider value={active ? open : null}>{children}</QuietPlayContext.Provider>;
}

/** What a play button's tap does in Review's Quiet mode; null when it plays as usual. */
export function useQuietPlay(): (() => void) | null {
  return useContext(QuietPlayContext);
}
