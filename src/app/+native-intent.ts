import { router } from 'expo-router';
import { linkOpensScreen } from '../core/links';

/**
 * Runs for every link that opens the app (a dundundun task's franki://wanikani or franki://read).
 * A link that asks for a screen is pushed onto the stack as it stands, so a screen left open
 * earlier (a cram's planning step) stayed under it and showed again once the linked screen went,
 * which read as the app jumping there by itself. Closing every pushed screen first leaves the
 * link's screen over the tabs alone. A cold start has nothing pushed, and a link that only opens
 * the app (`franki://`) leaves what you were doing alone.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string {
  if (!initial && linkOpensScreen(path) && router.canDismiss()) router.dismissAll();
  return path;
}
