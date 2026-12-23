// A request made again by itself while the server doesn't answer, so a restart (server/update.sh, after each
// merge that changes it) or a moment with no signal doesn't end a conversation in an error. Pure, so it's tested.
import { LONGEST_MS } from '../core/connection';
import { isOffline } from '../core/held';

/** How long it goes on trying after the first failure. */
export const KEEP_TRYING_MS = 60_000;
/** Said while it does. */
export const TRYING_AGAIN = "The server isn't answering. Trying again.";

/** The server never took the request: nothing there, or Caddy with Read & Listen not up behind it (502). Not an answer that says no, which would only say it again. */
const unanswered = (e: unknown): boolean => isOffline(e) || (e instanceof Error && (e as { status?: unknown }).status === 502);

/** Waits between tries: 2 seconds, then 4, 8 and 10. */
const pauseMs = (tries: number) => Math.min(10_000, 2_000 * 2 ** tries);

/**
 * `ask`'s answer, asked again while nothing answers it, for up to a minute; then its last error. `onWait` is told
 * each time it's about to wait. It stops once `wanted` says no (the screen moved on). A request that waited as long
 * as any may (`LONGEST_MS`) reached a server that was slow, and isn't made again.
 */
export async function keepTrying<T>(ask: () => Promise<T>, o: {
  wanted: () => boolean;
  onWait: () => void;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}): Promise<T> {
  const now = o.now ?? Date.now;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((done) => { setTimeout(done, ms); }));
  let failedAt: number | null = null;
  for (let tries = 0; ; tries++) {
    const asked = now();
    try {
      return await ask();
    } catch (e) {
      failedAt ??= now();
      const slow = now() - asked > LONGEST_MS - 1000;
      if (!unanswered(e) || slow || !o.wanted() || now() - failedAt >= KEEP_TRYING_MS) throw e;
      o.onWait();
      await sleep(pauseMs(tries));
      if (!o.wanted()) throw e;
    }
  }
}
