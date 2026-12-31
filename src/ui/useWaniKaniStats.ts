import { useCallback, useEffect, useRef, useState } from 'react';
import type { WaniKaniApi, WaniKaniUser } from '../wanikani/api';
import type { Assignment } from '../wanikani/subjects';
import { FORECAST_HOURS, hourlyForecast, levelProgress, waniKaniReport, type WaniKaniReport, type WaniKaniStats } from '../wanikani/stats';
import { loadStats, saveStats } from '../wanikani/storage';

/** The stats are read again at most this often, unless a screen asks for them. */
const STATS_EVERY_MS = 5 * 60_000;
/**
 * A read that's forced (a session closing, the stats screen opening) still isn't made again this soon
 * after the last: what it would read is moments old, and the requests count against WaniKani's rate limit (pace.ts).
 */
export const FORCED_AGAIN_MS = 30_000;

/**
 * WaniKani's stage counts, the level's progress and the reviews coming up, for the row's stage bar
 * and the stats screen. Called in one line by `useWaniKani`, which hands it the counts it has just
 * read. A read that fails leaves the last one (kept on the phone) standing.
 */
export function useWaniKaniStats(api: WaniKaniApi | null) {
  const [stats, setStats] = useState<WaniKaniStats | null>(null);
  // The report of a read made since launch, the only one dundundun is sent (useWaniKaniReport). The saved
  // stats hold one too, but the server dates a report by when it arrives, so an old one would pass for now.
  const [readNow, setReadNow] = useState<WaniKaniReport | null>(null);
  const last = useRef(0);
  const reading = useRef(false);
  // The api a read began with: one begun before sign-out or a new token must not write what it read.
  const current = useRef(api);
  current.current = api;

  useEffect(() => {
    setReadNow(null);
    if (!api) {
      setStats(null);
      last.current = 0;
      return;
    }
    loadStats().then((s) => { if (current.current === api) setStats((now) => now ?? s); });
  }, [api]);

  // `leaveOut` drops what the study screen drops (handed-off and skipped words), so the forecast agrees with the counts.
  const read = useCallback(async (user: WaniKaniUser, apprentice: number, leaveOut: <T extends Assignment>(list: T[]) => T[], lessons: { available: number; started: number }, force = false) => {
    if (!api || reading.current) return;
    if (Date.now() - last.current < (force ? FORCED_AGAIN_MS : STATS_EVERY_MS)) return;
    reading.current = true;
    last.current = Date.now();
    try {
      const asked = new Date();
      const [stages, kanji, upcoming] = await Promise.all([
        api.stageCounts(user.maxLevel),
        api.levelKanji(user.level),
        api.reviewsBefore(user.maxLevel, new Date(asked.getTime() + FORECAST_HOURS * 3_600_000)),
      ]);
      if (current.current !== api) return;
      const kept = leaveOut(upcoming);
      const batches = kept.flatMap((a) => (a.availableAt ? [{ availableAt: a.availableAt, count: 1 }] : []));
      const now = new Date();
      const next: WaniKaniStats = {
        savedAt: now.toISOString(),
        level: user.level,
        stages: { apprentice, ...stages },
        progress: levelProgress(user.level, kanji.total, kanji.passed),
        forecast: hourlyForecast(batches, now),
        report: waniKaniReport(kept, now, lessons.available, lessons.started, apprentice),
      };
      setStats(next);
      setReadNow(next.report ?? null);
      saveStats(next);
    } catch {
      // Not reached: the last read stays, and the next refresh tries again.
      last.current = 0;
    } finally {
      reading.current = false;
    }
  }, [api]);

  return { stats, readNow, readStats: read };
}
