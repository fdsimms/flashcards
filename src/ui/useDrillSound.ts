import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * What a skill drill says, under the same rules as a card's own sounds. `autoSay` is a sound nobody asked for: silent
 * when the preset's "Play audio on its own" is off, and kept while `hold` (the volume warning, or a missed card's
 * cover), to play once that clears if its card is still showing. `auto` holds any other sound to the same rules (a
 * Hearing sounds word, which has a player of its own: SkillHearing.tsx). `say` is a play button's tap, which always plays.
 */
export function useDrillSound({ showing, hold, enabled, say }: {
  /** The showing on screen (Review's `showing`): a held sound from another one is dropped. */
  showing: string | undefined;
  hold: boolean;
  enabled: boolean;
  say: (text: string, speech: string, opts?: { wait?: boolean }) => void;
}) {
  const [held, setHeld] = useState<{ showing: string | undefined; run: () => void } | null>(null);
  // Read at the time of the call: listening and effects call these after the render they came from.
  const now = useRef({ showing, hold, enabled });
  now.current = { showing, hold, enabled };
  const tap = useCallback((text: string, speech: string) => { setHeld(null); say(text, speech); }, [say]);
  const auto = useCallback((run: () => void) => {
    if (!now.current.enabled) return;
    if (now.current.hold) setHeld({ showing: now.current.showing, run });
    else { setHeld(null); run(); }
  }, []);
  const autoSay = useCallback((text: string, speech: string) => auto(() => say(text, speech, { wait: true })), [auto, say]);
  /** Drops a held sound: its play button was tapped, or the question it was for has gone. */
  const dropHeld = useCallback(() => setHeld(null), []);
  useEffect(() => {
    if (hold || !held) return;
    setHeld(null);
    if (enabled && held.showing === showing) held.run();
  }, [hold, held, showing, enabled]);
  return { say: tap, autoSay, auto, dropHeld, waiting: !!held && held.showing === showing, /** A sound nobody asked for would play now. */ playsAlone: enabled && !hold };
}
