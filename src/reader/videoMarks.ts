// Videos marked watched by hand (docs/read-and-listen/architecture.md, "Playing an episode"): kept on
// the phone, apart from the server's own Watched (a finished reading, from Watch's Finished). A video
// is marked by its YouTube id, so the mark shows in every playlist and channel that lists it, and
// works for one that was never prepared. Pure, so it's tested; useWatchedVideos.ts keeps the list in
// the documents folder. Never a rating and never logged as read.

/** The most videos whose mark is kept; the oldest go first. */
export const WATCHED_KEPT = 2000;

/** The marks with `id` marked or not. */
export function withWatchedMark(ids: readonly string[], id: string, on: boolean): string[] {
  const rest = ids.filter((x) => x !== id);
  return on ? [...rest, id].slice(-WATCHED_KEPT) : rest;
}

/** The kept marks, read leniently: anything unreadable is dropped. */
export function parseWatchedMarks(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((x): x is string => typeof x === 'string' && x.length > 0))].slice(-WATCHED_KEPT);
}
