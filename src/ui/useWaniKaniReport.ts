import { useEffect, useRef } from 'react';
import type { WaniKaniStats } from '../wanikani/stats';
import type { ReaderState } from './useReader';

/**
 * Sends WaniKani as dundundun's WaniKani tasks count it (reviews up and coming, lessons, Apprentice; handed-off
 * and skipped words left out) to Read & Listen's server whenever the stats are read, while Read & Listen is on
 * and its "Share today's counts and crams" setting is. dundundun reads it from `GET /api/status`
 * (`franki_wanikani`) and has no connection to WaniKani of its own.
 */
export function useWaniKaniReport(reader: ReaderState, stats: WaniKaniStats | null): void {
  const sent = useRef<string | null>(null);
  const { api, shareCounts } = reader;
  const report = stats?.report;
  useEffect(() => {
    if (!api || !shareCounts || !report) return;
    const key = `${stats?.savedAt}`;
    if (sent.current === key) return;
    // Recorded before the await so a second read while this is in flight doesn't send twice; a failed send is forgotten.
    sent.current = key;
    api.reportWaniKani(report).catch(() => {
      if (sent.current === key) sent.current = null;
    });
  }, [api, shareCounts, report, stats?.savedAt]);
}
