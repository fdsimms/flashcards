import { cramFromValue, type Cram } from '../core/cram';
import { utf8Decode, utf8Encode } from './protobuf';
import type { SyncDb } from './sync/collectionSync';
import { parseJson, stringifyJson } from './sync/json';
import { COL_MODIFIED_SQL } from './writeback';

/**
 * Crams (src/core/cram.ts), kept in the Anki collection so a sync carries them to every device and the
 * MCP (server/mcp/franki_mcp/crams.py, `CRAMS_KEY`) reads them and adds talking points, questions and
 * phrases. One config value, a JSON object from a cram's id to the cram, the way the other Franki values
 * are kept (weekFocus.ts, userFrames.ts). Anki keeps it without knowing it.
 *
 * A sync sends the whole config of whichever side changed last, so the value is kept small: every cram
 * not finished, and the `KEPT_FINISHED` finished most lately (the next cram's carried words and the
 * ideas read those). An older finished cram leaves the value and is kept on the phone alone
 * (`archived`), where the cram list still shows it.
 */
export const CRAMS_KEY = 'frankiCrams';

/** How many finished crams stay in the collection; older ones are kept on the phone alone. */
export const KEPT_FINISHED = 10;

/** The raw entries of a config value, by cram id: each left as it was written, so one this version can't read isn't lost by saving another. */
function entriesOf(val: Uint8Array | string | null | undefined): Record<string, unknown> {
  if (val == null) return {};
  try {
    const parsed = parseJson(typeof val === 'string' ? val : utf8Decode(val));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? { ...(parsed as Record<string, unknown>) } : {};
  } catch {
    return {};
  }
}

/** The crams in a config value, oldest first; an entry that isn't a cram, or is under another id, is left out. */
export function cramsFromConfig(val: Uint8Array | string | null | undefined): Cram[] {
  return Object.entries(entriesOf(val))
    .flatMap(([id, v]) => { const c = cramFromValue(v); return c && c.id === id ? [c] : []; })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** The finished crams past the newest `KEPT_FINISHED`, by when they finished: the ones to keep on the phone alone. */
export function cramsToArchive(crams: Cram[]): Cram[] {
  const finished = crams.filter((c) => c.finishedAt).sort((a, b) => b.finishedAt!.localeCompare(a.finishedAt!));
  return finished.slice(KEPT_FINISHED);
}

/**
 * Writes `crams` into the kept collection's value and takes out `removed` (by id), leaving every other entry
 * as it was, so a cram the MCP or another device saved meanwhile isn't touched. Then moves the finished
 * crams past `KEPT_FINISHED` out, and returns them for the phone to keep. Nothing is written when nothing
 * changes. Run inside `lockAnki`.
 */
export async function writeAnkiCrams(db: SyncDb, crams: Cram[], removed: string[], now: Date): Promise<{ archived: Cram[] }> {
  const stored = await db.first<{ val: Uint8Array }>('SELECT val FROM config WHERE KEY = ?', CRAMS_KEY);
  const entries = entriesOf(stored?.val);
  for (const id of removed) delete entries[id];
  for (const c of crams) entries[c.id] = c;
  const readable = Object.entries(entries).flatMap(([id, v]) => { const c = cramFromValue(v); return c && c.id === id ? [c] : []; });
  const archived = cramsToArchive(readable);
  for (const c of archived) delete entries[c.id];
  const sorted = Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b)));
  const empty = !Object.keys(sorted).length;
  const text = stringifyJson(sorted);
  if (empty ? !stored : stored && utf8Decode(stored.val) === text) return { archived };
  await db.transaction(async () => {
    if (empty) await db.run('DELETE FROM config WHERE KEY = ?', CRAMS_KEY);
    else await db.run('INSERT OR REPLACE INTO config (KEY, usn, mtime_secs, val) VALUES (?, -1, ?, ?)', CRAMS_KEY, Math.floor(now.getTime() / 1000), utf8Encode(text));
    await db.run(COL_MODIFIED_SQL, now.getTime());
  });
  return { archived };
}

/**
 * The crams to show from the collection's (`kept`) and the phone's own (`local`), oldest first, and which of
 * the phone's still need moving into the collection: every one it lacks but the finished ones it would move
 * straight back out. A cram in both is the collection's, the phone's copy being one not yet cleared.
 */
export function mergeCrams(kept: Cram[], local: Cram[]): { crams: Cram[]; unmoved: Cram[] } {
  const keptIds = new Set(kept.map((c) => c.id));
  const phoneOnly = local.filter((c) => !keptIds.has(c.id));
  const archived = new Set(cramsToArchive([...kept, ...phoneOnly]).map((c) => c.id));
  return {
    crams: [...kept, ...phoneOnly].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    unmoved: phoneOnly.filter((c) => !archived.has(c.id)),
  };
}
