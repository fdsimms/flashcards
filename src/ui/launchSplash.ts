import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { createLaunchGate } from '../core/launchSplash';

/**
 * The launch splash stays up until the collection has opened and a launch notification tap has
 * been acted on, so a cold launch opens onto the screen it is for (`src/core/launchSplash.ts`).
 * Imported for this side effect by the root layout, so it runs before the first render.
 */
SplashScreen.preventAutoHideAsync().catch(() => {});

/** Long enough for a large collection to open; past it the collection's own loading screen shows. */
const BACKSTOP_MS = 3000;

export const launchSplash = createLaunchGate(
  ['collection', 'notification'] as const,
  () => { SplashScreen.hideAsync().catch(() => {}); },
  (task, delayMs) => {
    if (delayMs > 0) {
      const timer = setTimeout(task, delayMs);
      return () => clearTimeout(timer);
    }
    const frame = requestAnimationFrame(() => task());
    return () => cancelAnimationFrame(frame);
  },
  BACKSTOP_MS,
);

/**
 * The collection's part: done once it is open, and the splash comes down at once when it failed to
 * open, so the retry is on screen. Called by AppProvider.
 */
export function useCollectionSplash(open: boolean, error: unknown): void {
  useEffect(() => {
    if (open) launchSplash.done('collection');
    else if (error) launchSplash.release();
  }, [open, error]);
}
