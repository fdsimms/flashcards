import { parseSpeaker, type Speaker } from '../core/speaker';
import { utf8Decode, utf8Encode } from './protobuf';
import type { SyncDb } from './sync/collectionSync';
import { parseJson, stringifyJson } from './sync/json';
import { COL_MODIFIED_SQL } from './writeback';

/**
 * Speaking about yourself (src/core/speaker.ts), kept in the Anki collection so a sync carries it and
 * the MCP reads the same key. One config value, the JSON string "masculine" or "feminine".
 */
export const SPEAKER_KEY = 'frankiSpeaker';

export function speakerFromValue(val: Uint8Array | string | null | undefined): Speaker | null {
  if (val == null) return null;
  try {
    return parseSpeaker(parseJson(typeof val === 'string' ? val : utf8Decode(val)));
  } catch {
    return null;
  }
}

/** Saves the choice in the kept collection, where a sync carries it. Nothing is written when it already says this. */
export async function setAnkiSpeaker(db: SyncDb, speaker: Speaker, now: Date): Promise<void> {
  const stored = await db.first<{ val: Uint8Array }>('SELECT val FROM config WHERE KEY = ?', SPEAKER_KEY);
  if (stored && speakerFromValue(stored.val) === speaker) return;
  await db.transaction(async () => {
    await db.run('INSERT OR REPLACE INTO config (KEY, usn, mtime_secs, val) VALUES (?, -1, ?, ?)',
      SPEAKER_KEY, Math.floor(now.getTime() / 1000), utf8Encode(stringifyJson(speaker)));
    await db.run(COL_MODIFIED_SQL, now.getTime());
  });
}
