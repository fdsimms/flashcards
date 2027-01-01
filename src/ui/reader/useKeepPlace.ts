import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';
import { heldRow, type Box } from '../../reader/follow';

/**
 * A text's rows by their place in it, and keeping what's on screen where it is when every row changes height at
 * once (English shown or hidden, another text size): the same scroll offset would be lines away from where it was.
 *
 * Call `hold` before the change, with the current row (-1 for none), and give `changed` the state that changes.
 * The held row (`heldRow`) is measured again in the layout effect, where React Native already knows the new
 * layout and hasn't drawn it, so the scroll lands in the same frame.
 */
export function useKeepPlace(scroller: RefObject<ScrollViewInstance | null>, changed: unknown) {
  const views = useRef<(ViewInstance | null)[]>([]);
  const refs = useRef<((v: ViewInstance | null) => void)[]>([]);
  const boxes = useRef<Box[]>([]);
  const scrollY = useRef(0);
  const viewHeight = useRef(0);
  const held = useRef<{ row: number; from: number } | null>(null);

  /** Where a row starts among the lines now; null for one that isn't drawn. */
  const topOf = (row: number): number | null => {
    const content = scroller.current?.getInnerViewRef();
    let top: number | null = null;
    if (content) views.current[row]?.measureLayout(content, (_x, y) => { top = y; });
    return top;
  };
  /** `becomes` says which row the held one is after the change, when the lines are put in other rows (Paragraphs). */
  const hold = (current: number, becomes?: (row: number) => number) => {
    const row = heldRow(boxes.current.map((box, i) => (views.current[i] ? box : undefined)), current, scrollY.current, viewHeight.current);
    const top = topOf(row);
    if (top === null) { held.current = null; return; }
    const from = top - scrollY.current;
    // Another row starts at its own words, so it's kept on screen even when the held one began above it.
    held.current = becomes ? { row: becomes(row), from: Math.max(0, from) } : { row, from };
  };
  useLayoutEffect(() => {
    const was = held.current;
    held.current = null;
    const top = was && topOf(was.row);
    if (!was || top === null) return;
    scrollY.current = Math.max(0, top - was.from);
    scroller.current?.scrollTo({ y: scrollY.current, animated: false });
  }, [changed]); // eslint-disable-line react-hooks/exhaustive-deps -- only the change it was held for

  return {
    /** The ref for a row's view, the same function each time so a row isn't detached on every render. */
    rowRef: (row: number) => (refs.current[row] ??= (v) => { views.current[row] = v; }),
    boxes, scrollY, viewHeight, topOf, hold,
  };
}
