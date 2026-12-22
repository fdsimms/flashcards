import { space } from './theme';

/**
 * Where the deck list puts things. A top-level deck with subdecks is a tinted row above them, so
 * those sit flush with it. A deck inside a subdeck steps in under its parent, with a smaller mark
 * and a guide line down from the parent's. DeckRowView draws the rows, and a drag's drop line
 * (DeckDrag.tsx) has to agree with where they start, so the numbers live here.
 */

/** A row's own padding on the left, inside its card. */
export const ROW_PAD = space.m;
/** The round button that shows or hides subdecks, and the column it holds at the row's right edge. */
export const DISCLOSURE = 28;
/** A deck's mark, and the smaller one of a deck inside a subdeck. */
export const BADGE = 36;
export const SMALL_BADGE = 28;
export const badgeSize = (depth: number) => (depth < 2 ? BADGE : SMALL_BADGE);

/** How far each level below a subdeck steps in. */
const LEVEL_STEP = 30;
/** How far a row at `depth` steps in from a top-level deck's. */
export const rowIndent = (depth: number) => Math.max(0, depth - 1) * LEVEL_STEP;
/** The middle of the mark of a deck at `depth`, where the guide line down to its subdecks runs. */
export const guideX = (depth: number) => ROW_PAD + rowIndent(depth) + badgeSize(depth) / 2;

/** A subdeck isn't indented under a top-level deck, so the drop line steps in this far to show it would land as one. */
const SUBDECK_STEP = space.l;

/** Where a drag's drop line starts at `depth`, measured from the left edge of the deck list's card. */
export const deckRowX = (depth: number) => (depth < 2 ? ROW_PAD + depth * SUBDECK_STEP : ROW_PAD + rowIndent(depth));
