import { useCallback, useEffect, useMemo, useRef } from 'react';
import { sameSession, savedTaker, withSavedCards, withSavedNotes, type Ahead } from '../core/savedTaker';
import { sessionBuildSteps, type SessionBuild, type SessionBuildInput } from '../core/sessionBuild';
import type { Card, Note } from '../core/types';
import { startPass } from './busyMonitor';

/**
 * Takes the cards and notes a pass has saved (`useSkillRelease`, `useVerbCards`) into the open review, with the queue they
 * make already built (`savedTaker`): `take` is given them, and `builtFor` is that queue, once the session is the one it
 * was built for. `drawn` is what the queue on screen is built from, null while there is none.
 */
export function useSavedCards(
  drawn: SessionBuildInput | null,
  setCards: (change: (prev: Card[] | null) => Card[] | null) => void,
  setNotes: (change: (prev: Map<string, Note>) => Map<string, Note>) => void,
) {
  const latest = useRef(drawn);
  latest.current = drawn;
  const ahead = useRef<Ahead<SessionBuildInput, SessionBuild>>(undefined);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const take = useMemo(() => {
    const taker = savedTaker<SessionBuildInput, SessionBuild>({
      drawn: () => latest.current,
      open: () => mounted.current,
      build: sessionBuildSteps,
      onSlice: () => startPass('queue for saved cards'),
      show: (saved, next) => {
        ahead.current = next && { session: next.session, build: next.build };
        // The lists the queue was built from, unless an answer not drawn yet has changed them since.
        setNotes((prev) => (prev === next?.from.notes ? next.session.notes : withSavedNotes(prev, saved.notes)));
        setCards((prev) => (prev && prev === next?.from.cards ? next.session.cards : prev && withSavedCards(prev, saved)));
      },
    });
    return (cards: Card[], notes: Note[]) => { void taker({ cards, notes }); };
  }, [setCards, setNotes]);
  const builtFor = useCallback((session: SessionBuildInput) => (sameSession(session, ahead.current?.session) ? ahead.current?.build : undefined), []);
  return { take, builtFor };
}
