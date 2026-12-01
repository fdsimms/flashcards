import { Refusal } from '../core/failure';
import type { ApplyResult, EvaluateResult, Fit, OptimizeResult } from '../core/fsrsFit';

export type { ApplyResult, EvaluateResult, Fit, OptimizeResult };

/**
 * FSRS Optimize and Evaluate for a deck's preset, asked of the user's own server, where Anki's own
 * optimizer runs and saves new parameters as Anki's deck options do (server/mcp/franki_mcp/fsrs.py,
 * `POST /franki/fsrs`). The phone signs in with the sync key it already holds (Anki's host key). It syncs
 * first, so the server reads its latest reviews, and again after a change, to receive what was saved.
 * The server also optimizes each preset once a month by itself and keeps what it finds for the phone to
 * show (fsrsAuto.ts); nothing changes until Apply.
 */

export type FsrsRequest =
  | { action: 'evaluate' | 'optimize'; deck: string }
  | { action: 'apply'; deck: string; preset_id: number; params: number[]; reschedule: boolean }
  /** Keep current, of new weights the monthly check found: the server drops them. */
  | { action: 'dismiss'; deck: string; preset_id: number }
  /** Back to the weights before the preset's last change. */
  | { action: 'revert'; deck: string; reschedule: boolean };

/** Why the server couldn't do it, worded for the person who asked, to show as it is. */
export class FsrsRefused extends Refusal {}

/** Where Optimize is asked: the sync server's address, the MCP's path beside it (server/Caddyfile). */
export const fsrsUrl = (syncServer: string) => `${new URL(syncServer).origin}/franki/fsrs`;
/** What the connection guard checks when a request stalls. */
export const fsrsProbeUrl = (syncServer: string) => `${new URL(syncServer).origin}/mcp-health`;

const NO_MCP = "Optimize runs on your server's MCP, which isn't turned on. Turn it on as the server's README says (MCP), then try again.";
const NOT_YET = "Your server hasn't updated to a version with Optimize yet. It updates itself within about 15 minutes of a new version; try again then.";

/** Sends one request and reads its answer, or the reason it was refused. */
export async function askFsrs<T>(fetcher: typeof fetch, syncServer: string, key: string, body: FsrsRequest): Promise<T> {
  const r = await fetcher(fsrsUrl(syncServer), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  });
  if (r.status === 404 || r.status === 405) throw new FsrsRefused(NOT_YET);
  // Caddy answers 502 for the MCP's paths while the MCP isn't turned on (server/Caddyfile).
  if (r.status === 502) throw new FsrsRefused(NO_MCP);
  const json = await r.json().catch(() => null) as (T & { error?: string }) | null;
  if (!r.ok) throw new FsrsRefused(json?.error ?? `Your server couldn't do it (it answered ${r.status}). Try again.`);
  if (!json) throw new FsrsRefused("Your server's answer couldn't be read. Try again.");
  return json;
}
