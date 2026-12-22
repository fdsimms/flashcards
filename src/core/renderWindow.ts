/**
 * A long list drawn a screenful or so at a time (a podcast's whole feed can be hundreds of rows, and
 * drawing them all made starting a selection wait on every one). Pure, so it's tested.
 */

/** Rows drawn at first, and added each time the end comes near. */
export const WINDOW_STEP = 30;

/** Whether a scroll is within a screen of the end of what's drawn. */
export function nearEnd(offset: number, viewport: number, content: number): boolean {
  return viewport > 0 && offset + viewport * 2 >= content;
}

/** The first `limit` of two runs of rows drawn one after the other ("New since you last looked", then the rest). */
export function firstRows<T>(first: readonly T[], rest: readonly T[], limit: number): [T[], T[]] {
  return [first.slice(0, limit), rest.slice(0, Math.max(0, limit - first.length))];
}
