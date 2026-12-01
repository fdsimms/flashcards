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

/**
 * New weights the server's monthly check found (`auto_optimize` in server/mcp/franki_mcp/fsrs.py): an
 * Optimize result whose new weights fit the history better than the current ones, waiting to be applied
 * or declined. `found_at` is seconds since 1970.
 */
export interface FsrsProposal extends OptimizeResult { found_at: number }

/** A preset's last change of weights, by Apply here, the MCP or going back: before, after, and when (seconds since 1970). */
export interface FsrsChange { previous: number[]; params: number[]; at: number }

/** What the server keeps for a preset: new weights waiting, and its last change. */
export interface FsrsAuto { ready?: FsrsProposal; last?: FsrsChange }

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

/** What the result sheet leads with: whether the new weights are worth applying, in a sentence, before the numbers. */
export interface FitVerdict { recommend: boolean; tag: string; headline: string; detail: string }

/**
 * The verdict on an Optimize result. Anki optimizes log loss, so the weights are better when it is lower
 * and RMSE didn't get worse; with either fit missing there is nothing to compare, and the sheet recommends
 * neither way.
 */
export function fitVerdict(r: Pick<OptimizeResult, 'preset' | 'current_fit' | 'new_fit'>): FitVerdict {
  const { current_fit: was, new_fit: now } = r;
  if (!was || !now) {
    return { recommend: false, tag: 'No comparison', headline: 'Anki found new weights.', detail: "There isn't enough history to compare them with the current ones." };
  }
  if (now.log_loss < was.log_loss && now.rmse <= was.rmse) {
    return {
      recommend: true,
      tag: 'Recommended: apply',
      headline: 'These weights fit your reviews better.',
      detail: rmse(now) !== rmse(was)
        ? `For "${r.preset}", the app's guess at whether you'll remember a card is off by ${rmse(now)} instead of ${rmse(was)}.`
        : `For "${r.preset}", they predict your reviews a little better (log loss ${logLoss(now)} instead of ${logLoss(was)}).`,
    };
  }
  return { recommend: false, tag: 'Your call', headline: "These weights aren't clearly better.", detail: "They don't predict your reviews better on both measures. Keeping the current weights is fine." };
}

/**
 * The due-date choice on the Apply and Go back sheets, for the `count` review cards the change reaches
 * (Anki's "Reschedule cards on change", asked on the sheet instead of in an alert). `weights` is which
 * ones the cards are moving to. Keep due dates is the recommended answer: a change of weights never changes
 * retention, and every card's memory state is worked out again whichever is picked.
 */
export function rescheduleChoice(count: number, preset: string, weights: 'new' | 'earlier') {
  const one = count === 1;
  return {
    heading: `Due dates for ${count} ${one ? 'card' : 'cards'}`,
    keep: {
      label: 'Keep due dates (recommended)',
      hint: `${one ? 'This card keeps its date and uses' : 'Each card keeps its date and uses'} the ${weights} weights from its next review. Your queue today doesn't change.`,
    },
    move: {
      label: `Reschedule ${count} ${one ? 'card' : 'cards'}`,
      hint: `Moves ${one ? 'its due date' : 'their due dates'} now to match the ${weights} weights, as Anki's "Reschedule cards on change" does. This can't be undone.`,
    },
    footer: `Either way, every card on "${preset}" gets its memory state worked out again for the ${weights} weights.`,
  };
}

/** The sheet's main button, which follows the choice: "Apply, keep due dates", or `none` when there are no cards to move. */
export function chosenLabel(verb: string, none: string, count: number, reschedule: boolean): string {
  if (count === 0) return none;
  return reschedule ? `${verb} and reschedule ${count} ${count === 1 ? 'card' : 'cards'}` : `${verb}, keep due dates`;
}

const isWeights = (v: unknown): v is number[] => Array.isArray(v) && v.every((n) => typeof n === 'number' && Number.isFinite(n));
const isFit = (v: unknown): v is Fit => v !== null && typeof v === 'object' && Number.isFinite((v as Fit).log_loss) && Number.isFinite((v as Fit).rmse);
const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

function proposalOf(v: unknown, presetId: number): FsrsProposal | undefined {
  if (!isObject(v)) return undefined;
  const { preset, decks_sharing_it: decks, reviews_used: reviews, current_params: current, new_params: next, current_fit: was, new_fit: now, found_at: found } = v;
  if (typeof preset !== 'string' || !Array.isArray(decks) || !decks.every((d) => typeof d === 'string') || decks.length === 0) return undefined;
  if (typeof reviews !== 'number' || typeof found !== 'number' || !isWeights(current) || !isWeights(next) || next.length === 0 || !isFit(was) || !isFit(now)) return undefined;
  return { preset, preset_id: presetId, decks_sharing_it: decks, reviews_used: reviews, current_params: current, new_params: next, changed: true, current_fit: was, new_fit: now, found_at: found };
}

function changeOf(v: unknown): FsrsChange | undefined {
  if (!isObject(v) || !isWeights(v.previous) || !isWeights(v.params) || typeof v.at !== 'number') return undefined;
  return { previous: v.previous, params: v.params, at: v.at };
}

/** What the server keeps for each preset, by preset id, from the config value's JSON; anything that isn't an entry is dropped. */
export function parseFsrsAuto(text: string | null | undefined): Map<number, FsrsAuto> {
  const out = new Map<number, FsrsAuto>();
  if (!text) return out;
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return out; }
  if (!isObject(parsed)) return out;
  for (const [key, v] of Object.entries(parsed)) {
    const id = Number(key);
    if (!Number.isSafeInteger(id) || !isObject(v)) continue;
    const ready = proposalOf(v.ready, id);
    const last = changeOf(v.last);
    if (ready || last) out.set(id, { ...(ready ? { ready } : {}), ...(last ? { last } : {}) });
  }
  return out;
}

/** Whether two sets are the same weights, to the four places the server keeps (Anki stores 32-bit floats, so 0.4 reads back as 0.4000000059). */
export const sameWeights = (a: number[], b: number[]) => a.length === b.length && a.every((w, i) => Math.round(w * 1e4) === Math.round(b[i] * 1e4));

/**
 * The new weights still worth showing: for a preset this phone has, worked out against the weights it has
 * now. A preset optimized in Anki since has moved on, and the server drops its entry at its next look.
 */
export function proposalsReady(auto: ReadonlyMap<number, FsrsAuto>, weights: ReadonlyMap<number, number[]>): FsrsProposal[] {
  return [...auto.values()].flatMap((a) => {
    const now = a.ready ? weights.get(a.ready.preset_id) : undefined;
    return a.ready && now && sameWeights(now, a.ready.current_params) ? [a.ready] : [];
  }).sort((a, b) => a.preset.localeCompare(b.preset));
}

/** A preset's last change, when its weights are still the ones that change left: what going back undoes. */
export function changeToGoBackFrom(auto: FsrsAuto | undefined, weights: number[]): FsrsChange | undefined {
  return auto?.last && sameWeights(weights, auto.last.params) ? auto.last : undefined;
}

/** The decks a notice is about, by their own names: up to two, then how many more. */
export function decksPhrase(names: string[]): string {
  if (names.length <= 2) return names.join(' and ');
  const more = names.length - 2;
  return `${names[0]}, ${names[1]} and ${more} more ${more === 1 ? 'deck' : 'decks'}`;
}

/** A set of weights written out, as Anki's deck options show them. */
export const weightsText = (weights: number[]) => (weights.length === 0 ? "Anki's defaults" : weights.map((w) => String(Math.round(w * 1e4) / 1e4)).join(', '));

/** A time the server gave (seconds since 1970) as a date. */
export const serverDate = (seconds: number) => new Date(seconds * 1000);
