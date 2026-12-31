/** A random number maker that gives the same numbers each run, for a test that tries many. */
export function randomFrom(seed: number): () => number {
  let n = seed;
  return () => {
    n = (n * 1664525 + 1013904223) % 4294967296;
    return n / 4294967296;
  };
}
