/**
 * A link from outside the app (a dundundun task's franki://wanikani) landing on its screen without
 * the screen the app was left on sliding away in view first.
 *
 * iOS shows the app as it was left while it comes forward, and nothing the app does changes that
 * frame. What read as a flash was what came after it: the screens left open closing with their
 * slide, then the link's screen sliding in. While a link lands, every stack's screens take
 * `animation: 'none'` (`useStackScreenOptions` reads `isInstantLanding`), so the old screen is
 * replaced in one frame. The option has to reach the native screens before the pop or push it
 * governs, which is why `landInstantly` waits for frames before running the navigation, and
 * animations come back once that navigation would have finished sliding, so a tap afterwards
 * slides as usual.
 */

let depth = 0;
const listeners = new Set<() => void>();

function notify(): void {
  for (const fn of [...listeners]) fn();
}

/** Whether a link's navigation is under way and screens should come and go without sliding. */
export function isInstantLanding(): boolean {
  return depth > 0;
}

/** For `useSyncExternalStore`. Returns the unsubscribe. */
export function subscribeInstantLanding(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** How long a native stack's push or pop takes, with room: iOS slides in about 350ms. */
export const TRANSITION_SETTLE_MS = 450;

export interface LandingClock {
  /** Resolves once the screens have re-rendered with the new option and it has reached them. */
  optionsApplied(): Promise<void>;
  /** Calls `fn` once the navigation that follows would have finished. */
  afterSettle(fn: () => void): void;
}

const twoFrames = () => new Promise<void>((resolve) => {
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
});

const defaultClock: LandingClock = {
  optionsApplied: twoFrames,
  afterSettle: (fn) => { setTimeout(fn, TRANSITION_SETTLE_MS); },
};

/**
 * Turns animations off, waits for that to reach the screens, then runs `navigate` and returns what
 * it returns. Animations come back after the settle time, counted from when `navigate` finished, so
 * a navigation the caller starts with the result (Expo Router pushing the returned path) is covered
 * too. Overlapping calls share the window, which ends after the last of them.
 */
export async function landInstantly<T>(navigate: () => T, clock: LandingClock = defaultClock): Promise<T> {
  depth += 1;
  if (depth === 1) notify();
  try {
    await clock.optionsApplied();
    return navigate();
  } finally {
    clock.afterSettle(() => {
      depth -= 1;
      if (depth === 0) notify();
    });
  }
}
