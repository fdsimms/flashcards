import { router } from 'expo-router';
import { landInstantly } from '../core/linkLanding';
import { linkOpensScreen } from '../core/links';

/**
 * Runs for every link that opens the app (a dundundun task's franki://wanikani or franki://read).
 * A link that asks for a screen is pushed onto the stack as it stands, so a screen left open
 * earlier (a cram's planning step) stayed under it and showed again once the linked screen went,
 * which read as the app jumping there by itself. Closing every pushed screen first leaves the
 * link's screen over the tabs alone. A cold start has nothing pushed and opens straight onto the
 * link's screen, and a link that only opens the app (`franki://`) leaves what you were doing alone.
 *
 * Both the close and the push that follows (Expo Router's, with the returned path) happen without
 * sliding, so the screen the app was left on doesn't slide away in view first (`linkLanding.ts`).
 */
export async function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): Promise<string> {
  if (initial || !linkOpensScreen(path)) return path;
  try {
    return await landInstantly(() => {
      if (router.canDismiss()) router.dismissAll();
      return path;
    });
  } catch {
    // Throwing here can crash the app (Expo Router's own warning); the link still opens, with slides.
    return path;
  }
}
