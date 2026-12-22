// Pure geometry for "paint" selection: dragging a finger down the column of selection dots selects a
// run of rows instead of tapping each one (docs/read-and-listen/architecture.md, "Selecting several").
// Ported from the owner's todo app, where it has the same job. Every coordinate is window-space, the
// one space a PanResponder's pageX/pageY and a view's measureInWindow already agree on, so there are
// no scroll offsets or nesting to reconcile. Pure, so it's tested.

/** A row's measured vertical band on screen. */
export type PaintRowRect = {
  id: string;
  /** Window-space Y of the row's top edge. */
  top: number;
  /** Window-space Y of the row's bottom edge (exclusive). */
  bottom: number;
};

/**
 * Width of the strip along the list's trailing edge where a press can start painting: the screen's
 * margin, the row's padding and the dot.
 */
export const PAINT_GUTTER_WIDTH = 80;

/**
 * How long a finger rests on the dots before it paints. A finger that moves sooner is a scroll, so
 * scrolling never picks anything.
 */
export const PAINT_HOLD_MS = 200;

/** Vertical slack when resolving a touch to a row, so the hairline between rows resolves to the nearer one. */
export const ROW_HIT_SLOP = 6;

/**
 * The hit slop that keeps the paint gesture to the dots' strip: the trailing edge of the list's
 * centered column (`columnWidth` at most, so on an iPad the strip is beside the rows, not out in
 * the margin). A width of 0 (not measured yet) has no margin.
 */
export function paintHitSlop(containerWidth: number, columnWidth: number): { right: number; width: number } {
  const margin = Math.max(0, (containerWidth - columnWidth) / 2);
  return { right: margin ? -margin : 0, width: PAINT_GUTTER_WIDTH };
}

/**
 * The row `y` falls in, or the nearest one within `slop` when it lands between two. Null past the
 * ends of the list, so painting doesn't keep re-triggering the last row once the finger runs off it.
 */
export function rowIdAtY(rects: readonly PaintRowRect[], y: number, slop: number = ROW_HIT_SLOP): string | null {
  let bestId: string | null = null;
  let bestDist = Infinity;
  for (const r of rects) {
    const dist = Math.max(r.top - y, y - r.bottom, 0);
    if (dist === 0) return r.id;
    if (dist < bestDist) {
      bestDist = dist;
      bestId = r.id;
    }
  }
  return bestDist <= slop ? bestId : null;
}

/**
 * Every row the finger passed through moving from `fromId` to `toId`, in travel order and ending at
 * `toId`: moves are sampled, so a quick flick can jump several rows between two events. `rects` is
 * sorted top to bottom. A null or unknown `fromId` (the touch that starts the gesture, or a row that
 * has since gone) yields just the row under it.
 */
export function rowIdsBetween(rects: readonly PaintRowRect[], fromId: string | null, toId: string): string[] {
  const to = rects.findIndex((r) => r.id === toId);
  if (to < 0) return [];
  const from = fromId === null ? -1 : rects.findIndex((r) => r.id === fromId);
  if (from < 0) return [rects[to].id];
  if (from === to) return [];
  const step = to > from ? 1 : -1;
  const ids: string[] = [];
  for (let i = from + step; ; i += step) {
    ids.push(rects[i].id);
    if (i === to) break;
  }
  return ids;
}
