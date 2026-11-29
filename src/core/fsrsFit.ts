/**
 * What FSRS Optimize and Evaluate show (Anki options, Scheduling; FsrsResult.tsx): a preset's weights in
 * a word, a fit as Anki's Evaluate shows it, and what an Optimize run found.
 */

// What the server answers (src/anki/fsrsOptimize.ts, server/mcp/franki_mcp/fsrs.py).

/** How well a set of parameters predicts the history, as Anki's Evaluate reports it: lower is better for both. */
export interface Fit { log_loss: number; rmse: number }

export interface EvaluateResult {
  preset: string;
  preset_id: number;
  decks_sharing_it: string[];
  reviews: number;
  params: number[];
  /** Null when the history is too short for Anki to evaluate. */
  fit: Fit | null;
}

export interface OptimizeResult {
  preset: string;
  preset_id: number;
  decks_sharing_it: string[];
  reviews_used: number;
  current_params: number[];
  /** The current ones again when Anki couldn't do better (`changed` false). */
  new_params: number[];
  changed: boolean;
  current_fit: Fit | null;
  new_fit: Fit | null;
}

export interface ApplyResult { preset: string; decks_sharing_it: string[]; cards_rescheduled: number }

/** Anki suggests about this many reviews before optimizing; with fewer it often keeps the defaults. */
export const SUGGESTED_REVIEWS = 1000;

/** A preset's weights on the Scheduling page: Anki's defaults when it has none of its own. */
export const weightsLabel = (weights: number[]) => (weights.length === 0 ? "Anki's defaults" : `Optimized, ${weights.length}`);

export const logLoss = (f: Fit) => f.log_loss.toFixed(3);
export const rmse = (f: Fit) => `${f.rmse.toFixed(1)}%`;

/** The line under the result's title: what it was worked out from. */
export function fromReviews(reviews: number, decks: string[]): string {
  const n = reviews.toLocaleString('en-US');
  const which = decks.length === 1 ? decks[0] : decks.length === 2 ? `${decks[0]} and ${decks[1]}` : `${decks.slice(0, -1).join(', ')} and ${decks.at(-1)}`;
  return `From ${n} ${reviews === 1 ? 'review' : 'reviews'} of ${which}.`;
}

/** What an Optimize run says when there's nothing to apply, or undefined when there is. */
export function nothingToApply(r: OptimizeResult): string | undefined {
  if (r.changed) return undefined;
  const n = r.reviews_used.toLocaleString('en-US');
  return r.reviews_used < SUGGESTED_REVIEWS
    ? `Anki kept the current weights: ${n} reviews are too few to do better. Anki suggests about ${SUGGESTED_REVIEWS.toLocaleString('en-US')}.`
    : `Anki kept the current weights: with ${n} reviews it couldn't find better ones.`;
}
