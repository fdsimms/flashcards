import { PASS_MIN_MS, STALL_MIN_MS, withBusy, type Pass, type Stall } from '../core/answerTiming';

/**
 * A diagnostic for Settings, Decks and cards, Show answer timing: finds the stretches where the JS thread is
 * too busy to run a 20 ms timer (a tap in one waits and is handled late, which the answer timing can't see,
 * since it starts when the handler runs), and times each stretch of the one-time passes Review runs over the
 * collection when a deck opens (`inSlices` hands the thread back between them). Off, `startPass` does nothing and no timer runs.
 */
const TICK_MS = 20;

let timer: ReturnType<typeof setInterval> | undefined;
let last = 0;
let stalls: Stall[] = [];
let passes: Pass[] = [];

/** Starts watching (answer timing on) or stops (off). */
export function setBusyMonitor(on: boolean): void {
  if (timer) clearInterval(timer);
  timer = undefined;
  stalls = [];
  passes = [];
  if (!on) return;
  last = performance.now();
  timer = setInterval(() => {
    const now = performance.now();
    const late = now - last - TICK_MS;
    last = now;
    if (late >= STALL_MIN_MS) stalls = withBusy(stalls, { endedAt: now, ms: late });
  }, TICK_MS);
}

/** Starts timing a slice of a named pass; call the result when it ends. One that ran under `PASS_MIN_MS` isn't kept. */
export function startPass(name: string): () => void {
  if (!timer) return () => undefined;
  const from = performance.now();
  return () => {
    const now = performance.now();
    if (now - from >= PASS_MIN_MS) passes = withBusy(passes, { name, endedAt: now, ms: now - from });
  };
}

/** What has been noted, for the timing line. */
export const busySoFar = (): { stalls: Stall[]; passes: Pass[]; now: number } => ({ stalls, passes, now: performance.now() });
