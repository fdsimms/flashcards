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

/** A stretch where the JS thread was too busy to run its timer, so a tap in it waited: when it ended and how long it lasted. */
export interface Stall { endedAt: number; ms: number }
/** A named piece of background work that ran on the JS thread (a one-time pass over the collection). */
export interface Pass { name: string; endedAt: number; ms: number }

/** The shortest gap in the thread's timer that counts as a stall, and the shortest pass worth naming. */
export const STALL_MIN_MS = 120;
export const PASS_MIN_MS = 30;
/** How many of each are kept, and how far back the line looks. */
export const BUSY_KEPT = 8;
export const BUSY_WINDOW_MS = 30_000;

/** `list` with `item` added at the end, at most `BUSY_KEPT` kept. */
export function withBusy<T>(list: readonly T[], item: T): T[] {
  return [...list, item].slice(-BUSY_KEPT);
}

/**
 * What kept the thread busy lately: "Busy: 2900 ms, 4.1 s ago. 310 ms, 1.2 s ago. Work: skill release 2800 ms. verb
 * cards 90 ms." Stalls and passes older than `BUSY_WINDOW_MS` are left out; null when there are none.
 */
export function busyLine(stalls: readonly Stall[], passes: readonly Pass[], now: number): string | null {
  const recent = <T extends { endedAt: number }>(list: readonly T[]) => list.filter((x) => now - x.endedAt <= BUSY_WINDOW_MS);
  const ago = (endedAt: number) => `${((now - endedAt) / 1000).toFixed(1)} s ago`;
  const busy = recent(stalls).map((s) => `${Math.round(s.ms)} ms, ${ago(s.endedAt)}.`);
  const work = recent(passes).map((p) => `${p.name} ${Math.round(p.ms)} ms.`);
  const parts = [busy.length ? `Busy: ${busy.join(' ')}` : null, work.length ? `Work: ${work.join(' ')}` : null].filter((p): p is string => p !== null);
  return parts.length ? parts.join(' ') : null;
}
