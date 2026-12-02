import { describe, expect, it } from 'vitest';
import { isInstantLanding, landInstantly, subscribeInstantLanding, type LandingClock } from '../../src/core/linkLanding';

/** A clock the test drives: options reach the screens when `apply` runs, and the settle when `settle` does. */
function manualClock() {
  const applied: (() => void)[] = [];
  const settles: (() => void)[] = [];
  const clock: LandingClock = {
    optionsApplied: () => new Promise<void>((resolve) => applied.push(resolve)),
    afterSettle: (fn) => { settles.push(fn); },
  };
  return {
    clock,
    apply: async () => { for (const r of applied.splice(0)) r(); await Promise.resolve(); await Promise.resolve(); },
    settle: () => { for (const fn of settles.splice(0)) fn(); },
  };
}

describe('landInstantly', () => {
  it('turns animations off, waits for that to reach the screens, then navigates', async () => {
    const { clock, apply, settle } = manualClock();
    const seen: boolean[] = [];
    const off = subscribeInstantLanding(() => seen.push(isInstantLanding()));
    let ran = false;

    const landing = landInstantly(() => { ran = true; return 'franki://wanikani'; }, clock);
    expect(isInstantLanding()).toBe(true);
    expect(ran).toBe(false);

    await apply();
    await expect(landing).resolves.toBe('franki://wanikani');
    expect(ran).toBe(true);
    // Still off for the push Expo Router makes with the returned path.
    expect(isInstantLanding()).toBe(true);

    settle();
    expect(isInstantLanding()).toBe(false);
    expect(seen).toEqual([true, false]);
    off();
  });

  it('keeps animations off until the last of overlapping links has settled', async () => {
    const { clock, apply, settle } = manualClock();
    const first = landInstantly(() => 1, clock);
    await apply();
    await first;
    const second = landInstantly(() => 2, clock);
    settle();
    expect(isInstantLanding()).toBe(true);
    await apply();
    await second;
    settle();
    expect(isInstantLanding()).toBe(false);
  });

  it('turns animations back on when the navigation throws', async () => {
    const { clock, apply, settle } = manualClock();
    const landing = landInstantly(() => { throw new Error('no route'); }, clock);
    await apply();
    await expect(landing).rejects.toThrow('no route');
    settle();
    expect(isInstantLanding()).toBe(false);
  });
});
