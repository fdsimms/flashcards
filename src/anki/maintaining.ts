import { parseMaintaining, type Maintaining } from '../core/maintaining';
import type { Language } from '../reader/api';
import { utf8Decode, utf8Encode } from './protobuf';
import type { SyncDb } from './sync/collectionSync';
import { parseJson, stringifyJson } from './sync/json';
import { COL_MODIFIED_SQL } from './writeback';

/**
 * The languages being maintained rather than learned (src/core/maintaining.ts), kept in the Anki collection so a sync
 * carries them and the MCP reads them (`MAINTAINING_KEY` in server/mcp/franki_mcp/skills.py). One config value, a JSON
 * object from a language code to the study day it was set (`{"pl": "2026-12-22"}`). Anki keeps it without knowing it,
 * and never applies it, as with a progress gate. The value stays as `{}` once nothing is maintained, which is how a
 * device tells "all Learning" from a collection that has never held a choice (`ankiMaintaining`, src/db/ankiLink.ts).
 */
export const MAINTAINING_KEY = 'frankiMaintaining';

/** The languages in a config value, or null for no value at all. */
export function maintainingFromConfig(val: Uint8Array | string | null | undefined): Map<Language, string> | null {
  if (val == null) return null;
  try {
    return parseMaintaining(parseJson(typeof val === 'string' ? val : utf8Decode(val)));
  } catch {
    return new Map();
  }
}

/** As kept, in the collection and on the phone. */
export const maintainingText = (all: Maintaining): string => stringifyJson(Object.fromEntries([...all].sort(([a], [b]) => (a < b ? -1 : 1))));

/** `all` with one language set to Maintaining since a study day, or with null back to Learning. One maintained already keeps its day. */
export function withMaintaining(all: Maintaining, language: Language, since: string | null): Map<Language, string> {
  const next = new Map(all);
  if (since === null) next.delete(language);
  else if (!next.has(language)) next.set(language, since);
  return next;
}

/** Writes them into the kept collection, where a sync carries them. Nothing is written when it already says this. */
export async function setAnkiMaintaining(db: SyncDb, all: Maintaining, now: Date): Promise<void> {
  const text = maintainingText(all);
  const stored = await db.first<{ val: Uint8Array }>('SELECT val FROM config WHERE KEY = ?', MAINTAINING_KEY);
  const kept = maintainingFromConfig(stored?.val);
  if (kept && maintainingText(kept) === text) return;
  await db.transaction(async () => {
    await db.run('INSERT OR REPLACE INTO config (KEY, usn, mtime_secs, val) VALUES (?, -1, ?, ?)',
      MAINTAINING_KEY, Math.floor(now.getTime() / 1000), utf8Encode(text));
    await db.run(COL_MODIFIED_SQL, now.getTime());
  });
}
