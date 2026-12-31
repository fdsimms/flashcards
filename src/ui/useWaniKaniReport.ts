import { useEffect, useRef } from 'react';
import type { WaniKaniReport } from '../wanikani/stats';
import type { ReaderState } from './useReader';

/**
 * Sends WaniKani as dundundun's WaniKani tasks count it (reviews up and coming, lessons, Apprentice; handed-off
 * and skipped words left out) to Read & Listen's server after each read of the stats, while Read & Listen is on
 * and its "Share today's counts and crams" setting is. dundundun reads it from `GET /api/status`
 * (`franki_wanikani`) and has no connection to WaniKani of its own. `report` is from a read made since launch
 * (`readNow`), never the saved stats'.
 */
export function useWaniKaniReport(reader: ReaderState, report: WaniKaniReport | null): void {
  const sent = useRef<WaniKaniReport | null>(null);
  const { api, shareCounts } = reader;
  useEffect(() => {
    if (!api || !shareCounts || !report) return;
    if (sent.current === report) return;
    // Recorded before the await so a second run while this is in flight doesn't send twice; a failed send is forgotten.
    sent.current = report;
    api.reportWaniKani(report).catch(() => {
      if (sent.current === report) sent.current = null;
    });
  }, [api, shareCounts, report]);
}
