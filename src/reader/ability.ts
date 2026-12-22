// What the learner can do, on Your level (docs/read-and-listen/architecture.md, "Your level"): how fast they read
// and how much they understand by ear, from the server's log (`GET /api/ability`, server/reader ability.py). Pure,
// so it's tested. Nothing here grades a card or steers a text.
import { median } from '../core/answerTiming';
import type { Ability } from './api';

export type Speed = Ability['speeds'][number];
export type EarWeek = Ability['by_ear'][number];

/** Fewer texts than this say nothing about a speed: one hard text would be the whole of it. */
export const MIN_SPEEDS = 3;

/** "Dec 9", from a study day's key. */
export function dayText(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return monthDay(new Date(y, m - 1, d));
}
const monthDay = (d: Date): string => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export interface SpeedSummary {
  /** The middle of the latest texts' speeds, in words a minute. */
  now: number;
  /** The one before it, once there are enough texts for both. */
  before?: number;
  /** How many of the texts are in the latest half; the ones before them are the rest. */
  latest: number;
  text: string;
}

/**
 * How fast the learner reads now, and before: the texts split in two halves once each has `MIN_SPEEDS`, each its
 * middle speed, so one text read with half its words looked up doesn't decide it. Undefined with too few texts.
 */
export function speedSummary(speeds: readonly Speed[]): SpeedSummary | undefined {
  const n = speeds.length;
  if (n < MIN_SPEEDS) return undefined;
  const latest = n >= MIN_SPEEDS * 2 ? Math.floor(n / 2) : n;
  const middle = (part: readonly Speed[]) => Math.round(median(part.map((s) => s.words_a_minute))!);
  const now = middle(speeds.slice(n - latest));
  const before = latest < n ? middle(speeds.slice(0, n - latest)) : undefined;
  const text = `The middle of your last ${latest} texts, including time spent looking words up.${before === undefined ? '' : ` It was ${before} for the ${n - latest} before.`}`;
  return { now, before, latest, text };
}

/** A text's dot, said in full: "Dec 9: 17 words a minute". */
export const speedText = (s: Speed): string => `${dayText(s.day)}: ${Math.round(s.words_a_minute)} words a minute`;

/** The top of the chart: a round number the fastest text fits under, with a line at its half. */
export function speedTop(speeds: readonly Speed[]): number {
  const most = Math.max(0, ...speeds.map((s) => s.words_a_minute));
  return [20, 50, 100, 150, 200, 300].find((top) => most <= top) ?? 300;
}

/** How many of the weeks with questions are listed. */
const EAR_ROWS = 4;

/** The latest weeks' rows, oldest first, each with its name: `mondayOf` gives the start of the week so many weeks ago. */
export function earRows(weeks: readonly EarWeek[], mondayOf: (weeksAgo: number) => Date): { key: number; label: string; right: number; asked: number }[] {
  return weeks.slice(-EAR_ROWS).map((w) => ({ key: w.weeks_ago, label: `Week of ${monthDay(mondayOf(w.weeks_ago))}`, right: w.right, asked: w.asked }));
}

/** The latest week's score and what it is of: "4 of 5", "questions right last week". */
export function earHeadline(weeks: readonly EarWeek[], mondayOf: (weeksAgo: number) => Date): { figure: string; of: string } | undefined {
  const last = weeks[weeks.length - 1];
  if (!last) return undefined;
  const when = last.weeks_ago === 0 ? 'this week' : last.weeks_ago === 1 ? 'last week' : `in the week of ${monthDay(mondayOf(last.weeks_ago))}`;
  return { figure: `${last.right} of ${last.asked}`, of: `${last.asked === 1 ? 'question' : 'questions'} right ${when}` };
}
