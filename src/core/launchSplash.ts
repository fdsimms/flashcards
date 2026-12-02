/**
 * When the launch splash comes down: once everything that decides the first screen has answered,
 * so a cold launch opens onto that screen instead of showing another one first and jumping.
 *
 * Without it the splash hid on the first render, which is the collection's loading spinner, then
 * the tabs, and only then the screen a launch notification asked for (a backup reminder's Backup).
 * The gate waits for each named source to say it is done, then hides a frame later so the splash
 * fades onto the screen that frame drew. A backstop hides it regardless, so a source that never
 * answers (a collection slow to open) costs a wait, never a stuck splash, and `release` hides it at
 * once for something the person has to see now (the collection failing to open).
 */

export type Defer = (task: () => void, delayMs: number) => () => void;

export interface LaunchGate<S extends string> {
  /** `source` has done what it does at launch, or found there was nothing to do. */
  done(source: S): void;
  /** Hide now, whatever is still outstanding. */
  release(): void;
}

export function createLaunchGate<S extends string>(
  sources: readonly S[],
  hide: () => void,
  defer: Defer,
  backstopMs: number,
): LaunchGate<S> {
  const waiting = new Set<S>(sources);
  let hidden = false;
  const hideNow = () => {
    if (hidden) return;
    hidden = true;
    cancelBackstop();
    hide();
  };
  const cancelBackstop = defer(hideNow, backstopMs);
  return {
    done(source) {
      if (hidden || !waiting.delete(source) || waiting.size > 0) return;
      // A frame later, so the splash fades onto the screen rather than onto the commit about to draw it.
      defer(hideNow, 0);
    },
    release: hideNow,
  };
}
