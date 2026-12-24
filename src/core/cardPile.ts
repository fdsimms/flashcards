/**
 * How many cards show under the top one of a deck's pile, so a deck with a lot waiting looks thicker than
 * one with a few. A rough sense of size beside the count itself, so it stops at four.
 */
export function pileLayers(waiting: number): number {
  if (waiting <= 0) return 0;
  if (waiting < 10) return 1;
  if (waiting < 20) return 2;
  return waiting < 40 ? 3 : 4;
}
