import { useEffect, useMemo, useRef } from 'react';
import { stillAsRead } from '../core/cardState';
import type { Card, Note } from '../core/types';

export interface SessionNow {
  /** Whether the session is still on screen. */
  open: () => boolean;
  /** Each card's copy as it is now, leaving out one answered since (`stillAsRead`). */
  cards: (list: Card[]) => Card[];
  note: (id: string) => Note | undefined;
}

/**
 * A review session's cards and notes as they are now, for a pass that read them a while ago (`useSkillRelease`,
 * `useVerbCards`): answers and edits land while it works, and one written back as it was read would undo them.
 */
export function useSessionNow(cards: Card[] | null, notes: Map<string, Note>): SessionNow {
  const latest = useRef({ cards, notes });
  latest.current = { cards, notes };
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  return useMemo(() => ({
    open: () => mounted.current,
    cards: (list) => stillAsRead(list, latest.current.cards ?? []),
    note: (id) => latest.current.notes.get(id),
  }), []);
}
