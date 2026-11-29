/**
 * The notes Browse hands a tool it opens (Find and Replace, Find Duplicates): the ones its search shows, or
 * the ones picked. Kept here, by a key passed as the route's parameter, rather than in the route itself,
 * where thousands of ids would ride in the URL. Lost when the app restarts, so a tool opened from a stale
 * key says to open it from Browse again.
 */
const scopes = new Map<string, { noteIds: string[]; label: string }>();
let next = 0;

/** Keeps `noteIds` for a tool and gives the key to open it with. `label` says which notes, for its first line. */
export function keepBrowseScope(noteIds: string[], label: string): string {
  const key = String(++next);
  scopes.set(key, { noteIds, label });
  // Only the latest few are ever wanted: a tool is opened, used and closed.
  for (const k of [...scopes.keys()].slice(0, -5)) scopes.delete(k);
  return key;
}

export const browseScope = (key: string | undefined) => (key ? scopes.get(key) : undefined);

/** "the 312 notes Browse shows", "the 4 notes picked": what a tool works on. */
export function scopeLabel(count: number, picked: boolean): string {
  const n = `${count.toLocaleString('en-US')} ${count === 1 ? 'note' : 'notes'}`;
  return picked ? `the ${n} picked` : `the ${n} Browse shows`;
}
