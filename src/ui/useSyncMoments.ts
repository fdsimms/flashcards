import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import type { Repo } from '../db/repo';
import { reviewOpen } from './reviewOpen';
import { DECKS_PATH, TODAY_PATH } from './tabPaths';

/**
 * When the app syncs by itself, when sync is on: at launch, on coming back to the app (from Today
 * or the deck list, so a deck being studied isn't changed under it), and on leaving the app, unless
 * a review is open (reviewOpen.ts: a sync would end its Undo). With sync off, coming back counts
 * the decks again, as a sync would: a new study day may have started. Review's screen asks for the
 * sync after studying a deck, and useSync for the one when the connection comes back.
 */
export function useSyncMoments(repo: Repo | null, syncOn: boolean, sync: () => Promise<unknown>, refresh: () => Promise<void>) {
  const pathname = usePathname();
  const onDecks = pathname === TODAY_PATH || pathname === DECKS_PATH;
  const onDecksRef = useRef(onDecks);
  onDecksRef.current = onDecks;
  const syncOnRef = useRef(false);
  syncOnRef.current = syncOn;
  useEffect(() => { if (repo) sync(); }, [repo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') { if (!reviewOpen()) sync(); }
      else if (state === 'active' && onDecksRef.current) {
        if (syncOnRef.current) sync();
        else refresh();
      }
    });
    return () => sub.remove();
  }, [sync, refresh]);
}
