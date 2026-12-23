import { describe, expect, it } from 'vitest';
import { LONGEST_MS, OfflineError } from '../../src/core/connection';
import { ApiError } from '../../src/reader/api';
import { KEEP_TRYING_MS, keepTrying } from '../../src/reader/keepTrying';

/** A clock that only the waits and the requests move. */
function world(answers: (Error | string)[], tookMs = 1000) {
  let at = 0;
  let asked = 0;
  let waits = 0;
  let wanted = true;
  return {
    asked: () => asked,
    waits: () => waits,
    at: () => at,
    leave: () => { wanted = false; },
    run: () => keepTrying(async () => {
      at += tookMs;
      const a = answers[Math.min(asked, answers.length - 1)];
      asked++;
      if (typeof a !== 'string') throw a;
      return a;
    }, { wanted: () => wanted, onWait: () => { waits++; }, now: () => at, sleep: async (ms) => { at += ms; } }),
  };
}

const down = new ApiError("The server can't be reached.", 0);

describe('keepTrying', () => {
  it('asks again until the server is back', async () => {
    const w = world([down, new ApiError('Not running', 502), new OfflineError(), 'line']);
    expect(await w.run()).toBe('line');
    expect([w.asked(), w.waits(), w.at()]).toEqual([4, 3, 4000 + 2000 + 4000 + 8000]);
  });

  it('gives up after a minute, with what went wrong', async () => {
    const w = world([down]);
    await expect(w.run()).rejects.toBe(down);
    expect(w.at()).toBeGreaterThanOrEqual(KEEP_TRYING_MS);
    expect(w.at()).toBeLessThan(KEEP_TRYING_MS + 15_000);
  });

  it('does not ask again when the server answered with a reason', async () => {
    for (const status of [401, 422, 503]) {
      const no = new ApiError('No', status);
      const w = world([no, 'line']);
      await expect(w.run()).rejects.toBe(no);
      expect(w.asked()).toBe(1);
    }
  });

  it('does not repeat a request that waited as long as one may', async () => {
    const w = world([down, 'line'], LONGEST_MS);
    await expect(w.run()).rejects.toBe(down);
    expect(w.asked()).toBe(1);
  });

  it('stops once nobody is waiting for it', async () => {
    const w = world([down, 'line']);
    w.leave();
    await expect(w.run()).rejects.toBe(down);
    expect([w.asked(), w.waits()]).toEqual([1, 0]);
  });
});
