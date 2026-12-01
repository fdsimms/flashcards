import { useMemo } from 'react';
import { withWaniKaniRow, type DeckRow } from '../core/deckTree';
import type { WaniKaniState } from './useWaniKani';

/** Everything waiting, as Today's header counts it: the decks, and WaniKani's reviews and lessons. */
export function useWaitingRows(decks: DeckRow[], wanikani: WaniKaniState) {
  const wkReviews = wanikani.on ? wanikani.counts?.reviews : undefined;
  const wkLessons = wanikani.on ? wanikani.counts?.lessons : undefined;
  return useMemo(
    () => withWaniKaniRow(decks, wkReviews === undefined || wkLessons === undefined ? null : { reviews: wkReviews, lessons: wkLessons }),
    [decks, wkReviews, wkLessons],
  );
}
