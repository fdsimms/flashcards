/**
 * Review's answer timing (the ⋯ menu's Show answer timing): how long after an answer button is
 * pressed the next card is on screen, how long rebuilding the queue took, and when the answer
 * was saved. Measured on the phone, in the build in use, so a slow step shows which it is.
 */

/** One answer's timings, in milliseconds. */
export interface AnswerTiming {
  /** From Show answer to the frames after the back is drawn (the last flip, not the answer's). */
  flip?: number;
  /** From the press to the next card on screen (a template card's page loaded). */
  shown?: number;
  /** How long rebuilding the queue took, whenever it ran. */
  queue?: number;
  /** From the press to the answer written to the database and the kept Anki collection. */
  saved?: number;
}

/** How many answers "usually" is worked out over. */
export const TIMING_SAMPLES = 20;

/** The middle value (the mean of the middle two for an even count); undefined for none. */
export function median(values: readonly number[]): number | undefined {
  if (!values.length) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** The latest `shown` times, newest last, at most `TIMING_SAMPLES`. */
export function withSample(recent: readonly number[], shown: number): number[] {
  return [...recent, shown].slice(-TIMING_SAMPLES);
}

/**
 * The line Review shows: "Flip: 90 ms. Card shown: 48 ms (usually 52). Queue: 61 ms. Saved: 140 ms." Each part
 * appears once it's known; "usually" once three answers have been timed. Null before the first.
 */
export function timingLine(latest: AnswerTiming | undefined, recentShown: readonly number[]): string | null {
  if (!latest) return null;
  const ms = (v: number) => `${Math.round(v)} ms`;
  const usual = recentShown.length >= 3 ? median(recentShown) : undefined;
  const parts = [
    latest.flip !== undefined ? `Flip: ${ms(latest.flip)}.` : null,
    latest.shown !== undefined ? `Card shown: ${ms(latest.shown)}${usual !== undefined ? ` (usually ${Math.round(usual)})` : ''}.` : null,
    latest.queue !== undefined ? `Queue: ${ms(latest.queue)}.` : null,
    latest.saved !== undefined ? `Saved: ${ms(latest.saved)}.` : null,
  ].filter((p): p is string => p !== null);
  return parts.length ? parts.join(' ') : null;
}

/**
 * Opening a deck, in milliseconds, shown with the answer timing until the first answer: where the time
 * between the tap and the first card went. Times are from the tap that opened the deck where the
 * screen that opened it marked one, else from the review screen's first render.
 */
export interface OpenTiming {
  /** From the tap to the review screen's first frame. Missing when no tap was marked. */
  screen?: number;
  /** Reading the cards, notes, settings and today's answers, after any answer still being written. */
  reads?: number;
  /** Working out today's counts and the load balancer's days from what was read. */
  counts?: number;
  /** Working out the cards held back: lookalikes, reverse and listening cards, compounds, a series. */
  holds?: number;
  /** Building the queue from the rest. */
  queue?: number;
  /** From the tap (else the first render) to the first card on screen. */
  card?: number;
  /** Whether `card` counts from the tap. */
  fromTap?: boolean;
  /** Loads after the first before the first card showed: a sync's changes landing, or a screen closing over it. */
  again?: number;
}

/**
 * The opening's line: "Opening: Screen: 3100 ms after the tap. Reading: 1800 ms. Counts: 300 ms. Holds:
 * 200 ms. Queue: 150 ms. First card: 5200 ms after the tap. Loaded 2 times." Null until the first card.
 */
export function openLine(o: OpenTiming | undefined): string | null {
  if (!o || o.card === undefined) return null;
  const ms = (v: number) => `${Math.round(v)} ms`;
  const parts = [
    o.screen !== undefined ? `Screen: ${ms(o.screen)} after the tap.` : null,
    o.reads !== undefined ? `Reading: ${ms(o.reads)}.` : null,
    o.counts !== undefined ? `Counts: ${ms(o.counts)}.` : null,
    o.holds !== undefined ? `Holds: ${ms(o.holds)}.` : null,
    o.queue !== undefined ? `Queue: ${ms(o.queue)}.` : null,
    `First card: ${ms(o.card)}${o.fromTap ? ' after the tap' : ''}.`,
    o.again ? `Loaded ${o.again + 1} times.` : null,
  ].filter((p): p is string => p !== null);
  return `Opening: ${parts.join(' ')}`;
}
