import { parseWeekFocus, withFocus, type WeekFocus } from '../core/week';
import { utf8Decode, utf8Encode } from './protobuf';
import type { SyncDb } from './sync/collectionSync';
import { stringifyJson } from './sync/json';
import { COL_MODIFIED_SQL } from './writeback';

/**
 * Each language's focus for the week (src/core/week.ts), chosen on the weekly review or by the MCP's
 * `set_week_focus`, kept in the Anki collection so a sync carries it to every device and the MCP can read
 * and set it. One config value, a JSON object from a language code to its focus
 * (`{"pl": {"key": "endings", "label": "Endings", "week": "2026-11-30"}}`, with `next` for one chosen ahead); the MCP reads and writes the
 * same key (`WEEK_FOCUS_KEY` in server/mcp/franki_mcp/week.py). Anki keeps it without knowing it.
 */
export const WEEK_FOCUS_KEY = 'frankiWeekFocus';

/** The focuses in a config value, by language; anything that isn't one is dropped. */
export function weekFocusFromConfig(val: Uint8Array | string | null | undefined): Record<string, WeekFocus> {
  if (val == null) return {};
  return parseWeekFocus(typeof val === 'string' ? val : utf8Decode(val));
}

/** Sets a language's focus in the kept collection as `withFocus` keeps it, or with null clears this week's; only that language's entry changes. */
export async function setAnkiWeekFocus(db: SyncDb, language: string, chosen: WeekFocus | null, thisWeek: string, now: Date): Promise<void> {
  const stored = await db.first<{ val: Uint8Array }>('SELECT val FROM config WHERE KEY = ?', WEEK_FOCUS_KEY);
  const all = weekFocusFromConfig(stored?.val);
  const before = all[language];
  const focus = withFocus(before, chosen, thisWeek);
  if (JSON.stringify(focus) === JSON.stringify(before ?? null)) return;
  if (focus === null) delete all[language];
  else all[language] = focus;
  const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => a.localeCompare(b)));
  await db.transaction(async () => {
    await db.run('INSERT OR REPLACE INTO config (KEY, usn, mtime_secs, val) VALUES (?, -1, ?, ?)',
      WEEK_FOCUS_KEY, Math.floor(now.getTime() / 1000), utf8Encode(stringifyJson(sorted)));
    await db.run(COL_MODIFIED_SQL, now.getTime());
  });
}
