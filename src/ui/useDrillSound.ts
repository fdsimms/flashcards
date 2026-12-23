import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * What a skill drill says, under the same rules as a card's own sounds. `autoSay` is a sound nobody asked for: silent
 * when the preset's "Play audio on its own" is off, and kept while `hold` (the volume warning, or a missed card's
 * cover), to play once that clears if its card is still showing. `say` is a play button's tap, which always plays.
 */
export function useDrillSound({ showing, hold, enabled, say }: {
  /** The showing on screen (Review's `showing`): a held sound from another one is dropped. */
  showing: string | undefined;
  hold: boolean;
  enabled: boolean;
  say: (text: string, speech: string, opts?: { wait?: boolean }) => void;
}) {
  const [held, setHeld] = useState<{ showing: string | undefined; text: string; speech: string } | null>(null);
  // Read at the time of the call: listening and effects call these after the render they came from.
  const now = useRef({ showing, hold, enabled });
  now.current = { showing, hold, enabled };
  const tap = useCallback((text: string, speech: string) => { setHeld(null); say(text, speech); }, [say]);
  const autoSay = useCallback((text: string, speech: string) => {
    if (!now.current.enabled) return;
    if (now.current.hold) setHeld({ showing: now.current.showing, text, speech });
    else { setHeld(null); say(text, speech, { wait: true }); }
  }, [say]);
  useEffect(() => {
    if (hold || !held) return;
    setHeld(null);
    if (enabled && held.showing === showing) say(held.text, held.speech, { wait: true });
  }, [hold, held, showing, enabled, say]);
  return { say: tap, autoSay, waiting: !!held && held.showing === showing };
}
