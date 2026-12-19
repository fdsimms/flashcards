// When a video counts as watched and a podcast episode as played (docs/read-and-listen/architecture.md,
// "Playing an episode"): playback got to the last part of it, not that it was started. One rule for both,
// so a show's list, Up Next, Watch and a playlist never disagree. Pure, so it's tested. Never a rating.

/** The share of its length left at the end that counts as finished: credits, outros and sign-offs are rarely watched through. */
export const FINISHED_SHARE = 0.05;

/** The least left at the end that counts as finished, in seconds, so a short video isn't finished a few seconds early. */
export const FINISHED_MIN_SECONDS = 30;

/** How far from the end, in seconds, still counts as finished for something `length` seconds long. */
export const finishedWithin = (length: number): number => Math.max(FINISHED_MIN_SECONDS, length * FINISHED_SHARE);

/** Whether `at` seconds into something `length` seconds long (null or 0 when not known) is in its last part. */
export function reachedEnd(at: number, length: number | null): boolean {
  return length !== null && length > 0 && at >= length - finishedWithin(length);
}

/**
 * Whether the player saying it ended counts, given where playback was just before. A player that
 * reports an end far from the end (an error, a stalled stream) isn't a finish; with no length known
 * there's nothing to check it against, so the report stands.
 */
export function endCounts(at: number, length: number | null): boolean {
  return length === null || length <= 0 || reachedEnd(at, length);
}
