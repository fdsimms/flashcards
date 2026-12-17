import { useEffect, useRef } from 'react';
import type { WaniKaniStats } from '../wanikani/stats';
import type { ReaderState } from './useReader';

/**
 * Tells Read & Listen's server which WaniKani items Franki studies itself (handed off at Guru, radicals past
 * Guru, skipped), whenever the stats are read and the list changed, while Read & Listen is on and its "Share
 * today's counts and crams" setting is. dundundun's WaniKani task subtracts them from WaniKani's own
 * review count, which still lists them (`GET /api/status`, `franki_wanikani`).
 */
export function useWaniKaniReport(reader: ReaderState, stats: WaniKaniStats | null): void {
  const sent = useRef<string | null>(null);
  const { api, shareCounts } = reader;
  const leftOut = stats?.leftOut;
  useEffect(() => {
    if (!api || !shareCounts || !leftOut) return;
    const key = leftOut.join(',');
    if (sent.current === key) return;
    // Recorded before the await so a second read while this is in flight doesn't send twice; a failed send is forgotten.
    sent.current = key;
    api.reportWaniKani(leftOut).catch(() => {
      if (sent.current === key) sent.current = null;
    });
  }, [api, shareCounts, leftOut]);
}
