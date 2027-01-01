import { studyDayStart, nextStudyDayStart, studyDayKey } from './day';
import { isBuried, isDue, isInterdayLearning, studiable, type StudiedToday } from './queue';
import { addDays } from './vacation';
import type { Card } from './types';

/**
 * Catching up (Franki's own, never written to Anki; the owner's choice from a mock, 1 January 2027, over only pausing
 * new cards): once the overdue reviews would take longer than the minutes chosen, no new cards come in and each day's
 * reviews stop at that many minutes, likeliest remembered first (`isBehind`, order.ts), until none are overdue. It only
 * changes what's offered, never a schedule, and enters through `queueInput`, so the deck list and Review agree.
 * Skill cards' reviews are outside it, as they're outside every limit.
 */

export const CATCH_UP_MINUTES = [30, 45, 60, 90] as const;

export interface CatchUpPrefs {
  on: boolean;
  /** One of `CATCH_UP_MINUTES`. */
  minutes: number;
  /** The last study day it applied on, while it's still under way. */
  activeDay?: string;
  /** The study day "Review more today" was tapped on. */
  liftedDay?: string;
  /** What a review takes the learner (`answerTimes`), and the study day that was worked out on. */
  seconds?: number;
  secondsDay?: string;
}

export const DEFAULT_CATCH_UP: CatchUpPrefs = { on: false, minutes: 60 };

/** What `queueInput` applies while catching up. Undefined there: nothing changes. */
export interface CatchUpLimit {
  minutes: number;
  /** Seconds a review takes. */
  seconds: number;
  /** "Review more today": every review due is offered, and new cards stay paused. */
  lifted: boolean;
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

// Anything unreadable or out of range falls back to the default for that setting.
export function parseCatchUp(raw: string | null): CatchUpPrefs {
  let saved: Partial<Record<keyof CatchUpPrefs, unknown>> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object') saved = parsed as typeof saved;
  } catch {
    // Not JSON: use the defaults.
  }
  const day = (v: unknown) => (typeof v === 'string' && DAY_KEY.test(v) ? v : undefined);
  const activeDay = day(saved.activeDay);
  const liftedDay = day(saved.liftedDay);
  const secondsDay = day(saved.secondsDay);
  const seconds = typeof saved.seconds === 'number' && saved.seconds > 0 ? saved.seconds : undefined;
  return {
    on: saved.on === true,
    minutes: (CATCH_UP_MINUTES as readonly unknown[]).includes(saved.minutes) ? (saved.minutes as number) : DEFAULT_CATCH_UP.minutes,
    ...(activeDay ? { activeDay } : {}),
    ...(liftedDay ? { liftedDay } : {}),
    ...(seconds && secondsDay ? { seconds, secondsDay } : {}),
  };
}

/** A card a daily review limit counts, before the day it's due on is looked at. */
function countsAsReview(c: Card, now: Date, h: number, skill: ReadonlySet<string>): boolean {
  return (c.sched.state === 2 || isInterdayLearning(c, h)) && !skill.has(c.id) && c.filteredDeck === undefined && !isBuried(c, now, h);
}

/** The reviews that came due on an earlier study day and still wait. */
export function overdueReviews(cards: readonly Card[], skill: ReadonlySet<string>, now: Date, dayStartsAtHour: number): number {
  const today = studyDayStart(now, dayStartsAtHour).getTime();
  return studiable([...cards]).filter((c) => countsAsReview(c, now, dayStartsAtHour, skill) && new Date(c.sched.due).getTime() < today).length;
}

/**
 * Whether it applies now, and the setting as it should be kept. It starts when the overdue reviews pass the minutes
 * chosen, stays through the day they run out on (so finishing them doesn't bring the rest of the day back at once),
 * and ends the next day with nothing overdue.
 */
export function resolveCatchUp(
  prefs: CatchUpPrefs,
  a: { overdue: number; seconds: number; now: Date; dayStartsAtHour: number; onVacation: boolean },
): { prefs: CatchUpPrefs; limit: CatchUpLimit | undefined } {
  const today = studyDayKey(a.now, a.dayStartsAtHour);
  const { activeDay, ...rest } = prefs;
  // A vacation has limits of its own. What was under way waits for it to end.
  if (a.onVacation) return { prefs, limit: undefined };
  // A day without the app open doesn't end it while reviews are still overdue.
  const underWay = activeDay !== undefined && (activeDay === today || (a.overdue > 0 && activeDay <= addDays(today, -1)));
  const active = prefs.on && (underWay || a.overdue * a.seconds > prefs.minutes * 60);
  if (!active) return { prefs: activeDay === undefined ? prefs : rest, limit: undefined };
  return {
    prefs: activeDay === today ? prefs : { ...rest, activeDay: today },
    limit: { minutes: prefs.minutes, seconds: a.seconds, lifted: prefs.liftedDay === today },
  };
}

export interface CatchUpQuotas {
  /** The most reviews a deck (its subdecks included) offers in the whole day, by deck name. Missing: none due. */
  quotaFor: (deck: string) => number;
  /** Reviews left waiting beyond the day's minutes. */
  waiting: number;
}

/**
 * The day's reviews shared out between the decks, each in proportion to what it has: the minutes come to one
 * number of reviews for the whole collection. A deck's are what's due now and what was reviewed today, which an
 * answer moves from one to the other, so the share holds still through the day.
 */
export function catchUpQuotas(a: {
  limit: CatchUpLimit;
  cardsByDeck: ReadonlyMap<string, Card[]>;
  studied: ReadonlyMap<string, StudiedToday>;
  skill: ReadonlySet<string>;
  held: ReadonlySet<string> | undefined;
  now: Date;
  dayStartsAtHour: number;
}): CatchUpQuotas {
  const h = a.dayStartsAtHour;
  const nextDay = nextStudyDayStart(a.now, h).getTime();
  const totals = new Map<string, number>();
  const add = (deck: string, n: number) => {
    const parts = deck.split('::');
    for (let i = 1; i <= parts.length; i++) {
      const d = parts.slice(0, i).join('::');
      totals.set(d, (totals.get(d) ?? 0) + n);
    }
  };
  let due = 0;
  let done = 0;
  for (const [deck, cards] of a.cardsByDeck) {
    const n = studiable(cards).filter((c) => countsAsReview(c, a.now, h, a.skill) && !a.held?.has(c.id) && isDue(c, a.now, h, nextDay)).length;
    due += n;
    add(deck, n);
  }
  for (const [deck, s] of a.studied) {
    const n = Math.max(0, s.reviewed);
    done += n;
    add(deck, n);
  }
  const budget = Math.max(1, Math.floor(a.limit.minutes * 60 / a.limit.seconds));
  const share = a.limit.lifted || due + done <= budget ? 1 : budget / (due + done);
  return {
    quotaFor: (deck) => Math.ceil(share * (totals.get(deck) ?? 0)),
    waiting: share === 1 ? 0 : Math.max(0, due + done - Math.max(budget, done)),
  };
}
