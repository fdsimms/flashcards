import { useEffect } from 'react';
import type { Api } from '../reader/api';
import { parseCorrectedPoints, setCorrectedPoints } from '../tools/correctedPoints';
import { loadCorrectedPointsCopy, saveCorrectedPointsCopy } from '../tools/correctedPointsStorage';

/**
 * Which grammar points the learner was last corrected on, for the next lesson (src/tools/correctedPoints.ts): the phone's
 * copy at launch, then the server's list once Read & Listen is reached. `mistakesFound` reads it again after each correction.
 */
export function useCorrectedPoints(api: Api | null): void {
  useEffect(() => {
    void (async () => {
      setCorrectedPoints(parseCorrectedPoints(await loadCorrectedPointsCopy()));
      if (api) await refreshCorrectedPoints(api);
    })();
  }, [api]);
}

/** Reads the list again. A server that can't be reached leaves it as it was. */
export async function refreshCorrectedPoints(api: Pick<Api, 'correctedPoints'>): Promise<void> {
  try {
    const raw = await api.correctedPoints();
    setCorrectedPoints(parseCorrectedPoints(raw));
    saveCorrectedPointsCopy(raw);
  } catch {
    // Kept as it was.
  }
}
