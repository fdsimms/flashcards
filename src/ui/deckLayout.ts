import { SHEET_PAD } from './TableSheet';

/**
 * Where a deck's row puts things on the sheet. A deck inside another steps in under it. DeckCardRow draws the
 * rows, and a drag's drop line (DeckDrag.tsx) has to agree with where they start, so the numbers live here.
 */

/** The round button that shows or hides subdecks, and the column it holds at the row's right edge. */
export const DISCLOSURE = 28;

/** How far each level of subdecks steps in. */
const LEVEL_STEP = 22;

/** Where a row at `depth` starts, and a drag's drop line for it, measured from the sheet's left edge. */
export const deckRowX = (depth: number) => SHEET_PAD + depth * LEVEL_STEP;
