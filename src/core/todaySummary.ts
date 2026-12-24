import { computeStats, durationText, type Answer } from './stats';

/** How many study days back Today reads answers for today's summary. */
export const SUMMARY_LOOKBACK_DAYS = 30;

export interface TodaySummary {
  answered: number;
  takenMs: number;
  newCards: number;
  /** What Today says about it, one fact each, or none when nothing has been answered yet today. */
  facts: string[];
}

/**
 * What's been studied in today's study day, from every device's answers (`answersFrom`), counted by
 * `computeStats` so Today and Stats' Today box agree. A card counts as new today when its
 * first answer is today; `answers` has to reach back past today for that, so a learning card
 * answered yesterday isn't counted again (`SUMMARY_LOOKBACK_DAYS`).
 */
export function todaySummary(answers: Answer[], now: Date, dayStartsAtHour: number): TodaySummary {
  const { today } = computeStats({ cards: [], answers, now, dayStartsAtHour, days: 1 });
  const n = (v: number, one: string, many: string) => `${v.toLocaleString()} ${v === 1 ? one : many}`;
  const pace = answerPace(today.answered, today.takenMs);
  const facts = today.answered === 0
    ? []
    : [`${n(today.answered, 'answer', 'answers')} today`, durationText(today.takenMs), ...(pace ? [pace] : []), ...(today.newCards ? [`${today.newCards.toLocaleString()} new`] : [])];
  return { answered: today.answered, takenMs: today.takenMs, newCards: today.newCards, facts };
}

/**
 * The pace as seconds per answer ("7.3 s/card"), or null when no time was recorded. One decimal;
 * "<0.1 s/card" for anything faster.
 */
export function answerPace(answered: number, takenMs: number): string | null {
  const seconds = secondsPerCard(answered, takenMs);
  return seconds === null ? null : `${seconds} s/card`;
}

/** Seconds per answer without the unit ("7.3", "<0.1"), or null when no time was recorded. */
export function secondsPerCard(answered: number, takenMs: number): string | null {
  if (answered <= 0 || takenMs <= 0) return null;
  const seconds = takenMs / 1000 / answered;
  return seconds < 0.1 ? '<0.1' : seconds.toFixed(1);
}

/**
 * How far through today the bar on Today shows: the answers given today against those plus
 * what's still waiting (due and new). Answers count repeats (a card failed and seen again), so it's
 * a sense of progress rather than a share of cards; 1 once nothing is waiting.
 */
export function todayProgress(answered: number, waiting: number): number {
  if (waiting <= 0) return answered > 0 ? 1 : 0;
  return answered / (answered + waiting);
}
