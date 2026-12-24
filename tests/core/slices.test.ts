import { describe, expect, it } from 'vitest';
import { atOnce, inSlices, SLICE_MS } from '../../src/core/slices';

/** Steps that each take `ms` on the test's own clock. */
function work(count: number, ms: number) {
  const at = { time: 0, done: 0 };
  function* steps(): Generator<void, string> {
    for (let i = 0; i < count; i++) {
      at.time += ms;
      at.done += 1;
      yield;
    }
    return 'result';
  }
  return { at, steps: steps(), clock: () => at.time };
}

describe('inSlices', () => {
  it('gives the same result as running at once', async () => {
    const a = work(50, 1);
    expect(await inSlices(a.steps, { clock: a.clock })).toBe('result');
    expect(a.at.done).toBe(50);
    expect(atOnce(work(50, 1).steps)).toBe('result');
  });

  it('hands the thread back after each slice, so a tap waits for no more than one', async () => {
    const { at, steps, clock } = work(40, 1);
    const slices: number[] = [];
    const seen: number[] = [];
    const running = inSlices(steps, { clock, onSlice: () => { const from = at.time; return () => slices.push(at.time - from); } });
    // Nothing runs before the thread has been handed back once, and another timer gets its turn between slices.
    expect(at.done).toBe(0);
    const tap = setInterval(() => seen.push(at.done), 0);
    await running;
    clearInterval(tap);
    expect(slices.length).toBeGreaterThanOrEqual(40 / SLICE_MS);
    expect(Math.max(...slices)).toBeLessThanOrEqual(SLICE_MS);
    expect(seen.some((n) => n > 0 && n < 40)).toBe(true);
  });

  it('stops where it is once the work is no longer wanted', async () => {
    const { at, steps, clock } = work(40, 1);
    expect(await inSlices(steps, { clock, wanted: () => at.done < 10 })).toBeUndefined();
    expect(at.done).toBeGreaterThanOrEqual(10);
    expect(at.done).toBeLessThan(40);
  });

  it('passes on an error', async () => {
    function* broken(): Generator<void, void> { yield; throw new Error('no'); }
    await expect(inSlices(broken())).rejects.toThrow('no');
  });
});
