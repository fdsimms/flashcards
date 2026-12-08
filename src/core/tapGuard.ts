/** How long after a screen opens another tap that would open it again is ignored. */
export const OPEN_AGAIN_MS = 1000;

/**
 * Lets a tap through unless one already got through within `ms`. A second tap landing before the
 * screen the first one pushed is up would push it again, stacking two. `now` is a parameter so a
 * test can pin the clock.
 */
export function tapGuard(ms = OPEN_AGAIN_MS, now: () => number = Date.now): (() => boolean) & { release(): void } {
  let last = -Infinity;
  const ok = () => {
    const t = now();
    if (t - last < ms) return false;
    last = t;
    return true;
  };
  // Opens the window again at once, for a thing that has just closed (a sheet that was answered).
  return Object.assign(ok, { release() { last = -Infinity; } });
}
