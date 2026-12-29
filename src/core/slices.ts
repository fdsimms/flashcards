/**
 * Long work on the JS thread, done a slice at a time. While a function runs, a tap waits: a pass over the whole
 * collection as a deck opened held up Show answer. Work written as a generator, with a `yield` wherever it
 * may stop, is run here in slices short enough not to be felt, with the thread handed back between them.
 */

/** How long a slice runs before the thread is handed back: about half a frame, so a tap or a scroll waits for no more than that. */
export const SLICE_MS = 8;

/** Hands the thread back, so what was waiting for it (a tap) runs first: `inSlices` between slices, and other long work between its parts. */
export const handBack = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export interface SliceOptions {
  /** Read before each slice: once it says no (the screen was left), the work stops there and gives undefined. */
  wanted?: () => boolean;
  /** Called as each slice starts, and what it returns as the slice ends, to time them (`startPass`). */
  onSlice?: () => () => void;
  clock?: () => number;
}

/** Runs `steps` to its end in slices of about `SLICE_MS` (a single step longer than that runs whole), and gives its result. */
export function inSlices<T>(steps: Generator<unknown, T>, options?: SliceOptions & { wanted?: undefined }): Promise<T>;
export function inSlices<T>(steps: Generator<unknown, T>, options: SliceOptions): Promise<T | undefined>;
export async function inSlices<T>(steps: Generator<unknown, T>, { wanted, onSlice, clock = () => performance.now() }: SliceOptions = {}): Promise<T | undefined> {
  for (;;) {
    await handBack();
    if (wanted && !wanted()) return undefined;
    const ended = onSlice?.();
    const from = clock();
    let step;
    do step = steps.next(); while (!step.done && clock() - from < SLICE_MS);
    ended?.();
    if (step.done) return step.value;
  }
}

/** Runs `steps` to its end at once, for a caller that needs the result now (tests, a screen with nothing to show without it). */
export function atOnce<T>(steps: Generator<unknown, T>): T {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}
