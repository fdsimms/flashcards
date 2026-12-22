import { dayKeyOf } from '../core/day';
import { lessonsToday } from './prefs';
import type { ReviewBatch } from './stats';

/**
 * What the done screen's "Coming up" card lists (ui/WaniKaniUpcoming.tsx): the next batches of
 * reviews, each with the running total, and the lessons still to do.
 */

/** Batches listed one to a row; the reviews of any after them are counted on one line. */
export const UPCOMING_ROWS = 5;
/** A read older than this can't say that nothing is coming. */
const FRESH_MS = 3_600_000;

export interface UpcomingRow {
  at: Date;
  /** On the calendar day after `now`: the label beside a clock time, not a study day. */
  tomorrow: boolean;
  count: number;
  /** Reviews waiting by then: those up now and every batch through this one. */
  total: number;
}

export interface UpcomingReviews {
  rows: UpcomingRow[];
  /** Reviews in the batches past the last row. */
  more: number;
  /** Nothing comes up in the next 24 hours, from a read recent enough to say so. */
  none: boolean;
}

export function upcomingReviews(batches: readonly ReviewBatch[], savedAt: string, now: Date, reviewsNow: number): UpcomingReviews {
  const today = dayKeyOf(now);
  let total = reviewsNow;
  const ahead = batches
    .map((b) => ({ at: new Date(b.availableAt), count: b.count }))
    .filter((b) => b.at.getTime() > now.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .map((b) => ({ ...b, tomorrow: dayKeyOf(b.at) !== today, total: (total += b.count) }));
  return {
    rows: ahead.slice(0, UPCOMING_ROWS),
    more: ahead.slice(UPCOMING_ROWS).reduce((n, b) => n + b.count, 0),
    none: ahead.length === 0 && now.getTime() - Date.parse(savedAt) < FRESH_MS,
  };
}

export interface UpcomingLessons {
  label: 'Lessons now' | 'Lessons tomorrow' | 'Lessons waiting';
  count: number;
}

/**
 * The card's lessons line: how many can be done now, how many tomorrow once today's are used up, or
 * how many are waiting when the Apprentice limit (or a daily limit of none) holds them. Null with none.
 */
export function upcomingLessons(available: number, newPerDay: number, startedToday: number, apprentice: number, maxApprentice: number | null): UpcomingLessons | null {
  if (available <= 0) return null;
  const now = lessonsToday(available, newPerDay, startedToday, apprentice, maxApprentice);
  if (now > 0) return { label: 'Lessons now', count: now };
  const tomorrow = lessonsToday(available, newPerDay, 0, apprentice, maxApprentice);
  return tomorrow > 0 ? { label: 'Lessons tomorrow', count: tomorrow } : { label: 'Lessons waiting', count: available };
}
