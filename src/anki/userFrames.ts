import { Refusal } from '../core/failure';
import { NO_USER_FRAMES, parseUserFrames, type UserFrames } from '../tools/userFrames';
import { utf8Decode, utf8Encode } from './protobuf';
import type { SyncDb } from './sync/collectionSync';
import { parseJson, stringifyJson } from './sync/json';
import { COL_MODIFIED_SQL } from './writeback';

/**
 * The frames the owner adds (src/tools/userFrames.ts), kept in the Anki collection so a sync carries them and the
 * MCP (server/mcp/franki_mcp/frames.py) reads and writes the same ones. One config value, a JSON object with
 * `frames` (new frames, each with how every language says it) and `patterns` (a pattern for one of the app's own frames,
 * by frame id and language), the way the Azure voices are kept (audioVoices.ts). The MCP uses the same key
 * (`USER_FRAMES_KEY` in frames.py).
 */
export const USER_FRAMES_KEY = 'frankiFrames';

/** The frames in a config value, with whatever isn't a valid frame left out (`parseUserFrames`) and a line for each. */
export function userFramesFromConfig(val: Uint8Array | string | null | undefined): { frames: UserFrames; problems: string[] } {
  if (val == null) return { frames: NO_USER_FRAMES, problems: [] };
  let parsed: unknown;
  try { parsed = parseJson(typeof val === 'string' ? val : utf8Decode(val)); } catch { return { frames: NO_USER_FRAMES, problems: ['The saved frames could not be read.'] }; }
  return parseUserFrames(parsed);
}

/**
 * Saves the owner's frames in the kept collection, which a sync carries; none removes the entry. A frame that isn't
 * valid refuses the save with what is wrong (the editor says so first), so nothing half-checked is written.
 * Nothing is written when it already says this.
 */
export async function setAnkiUserFrames(db: SyncDb, frames: UserFrames, now: Date): Promise<void> {
  const { frames: clean, problems } = parseUserFrames(frames);
  if (problems.length) throw new Refusal(`These frames can't be saved: ${problems.join(' ')}`);
  const stored = await db.first<{ val: Uint8Array }>('SELECT val FROM config WHERE KEY = ?', USER_FRAMES_KEY);
  const empty = !clean.frames.length && !Object.keys(clean.patterns).length;
  if (empty && !stored) return;
  const text = stringifyJson(clean);
  if (!empty && stored && utf8Decode(stored.val) === text) return;
  await db.transaction(async () => {
    if (empty) await db.run('DELETE FROM config WHERE KEY = ?', USER_FRAMES_KEY);
    else await db.run('INSERT OR REPLACE INTO config (KEY, usn, mtime_secs, val) VALUES (?, -1, ?, ?)', USER_FRAMES_KEY, Math.floor(now.getTime() / 1000), utf8Encode(text));
    await db.run(COL_MODIFIED_SQL, now.getTime());
  });
}
