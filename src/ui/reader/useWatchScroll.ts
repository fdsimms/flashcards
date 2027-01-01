import { useEffect, useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance } from 'react-native';
import { lineSide, type Box } from '../../reader/follow';
import { space } from '../theme';
import { useKeepPlace } from './useKeepPlace';

/**
 * Watch's lines on screen: the line being said stays in view, a little below the top, English doesn't lose the
 * place (useKeepPlace), and `side` says which way the line lies once it's been scrolled out of view, for the
 * button that goes back to it (ReaderJumpToLine).
 */
export function useWatchScroll({ line, english, hidden, covered, still }: {
  /** The line being said, -1 before the first. */
  line: number;
  english: boolean;
  /** Hide text: the lines aren't drawn. */
  hidden: boolean;
  /** Search or theater mode is on: the lines aren't followed, and are gone back to once it's off. */
  covered: boolean;
  /** Whether a phrase is held or explained, when the lines sit still under the finger and the popup. */
  still: () => boolean;
}) {
  const scroller = useRef<ScrollViewInstance>(null);
  const place = useKeepPlace(scroller, english);
  const [side, setSide] = useState<'above' | 'below' | null>(null);
  // The lines are where the app scrolled them, or on their way: nothing to go back to until they're dragged.
  const following = useRef(true);
  const now = useRef({ line, off: false });
  now.current = { line, off: hidden || covered };

  const update = () => {
    const box = now.current.off || following.current ? undefined : place.boxes.current[now.current.line];
    const next = box && place.viewHeight.current ? lineSide(box, place.scrollY.current, place.viewHeight.current) : null;
    setSide((prev) => (prev === next ? prev : next));
  };
  const follow = () => {
    const top = place.topOf(now.current.line);
    if (top === null) return;
    following.current = true;
    update();
    scroller.current?.scrollTo({ y: Math.max(0, top - space.xl), animated: true });
  };
  useEffect(() => {
    // The lines are drawn again from the top when they're shown.
    if (hidden) place.scrollY.current = 0;
    if (line >= 0 && !hidden && !covered && !still()) follow(); else update();
  }, [line, hidden, covered]); // eslint-disable-line react-hooks/exhaustive-deps -- when the line or what's over it changes, and not when a phrase lets go

  return {
    side,
    /** Scrolls back to the line being said. */
    follow,
    /** Call before English is shown or hidden. */
    hold: () => place.hold(now.current.line),
    rowRef: place.rowRef,
    /** A row's place among the lines, as it's laid out. */
    onBox: (row: number, box: Box) => { place.boxes.current[row] = box; if (row === now.current.line) update(); },
    /** Call when the lines start being dragged (a tap on the status bar, which scrolls to the top, is heard below). */
    onDrag: () => { following.current = false; },
    scrollProps: {
      ref: scroller,
      scrollEventThrottle: 100,
      onLayout: (e: LayoutChangeEvent) => { place.viewHeight.current = e.nativeEvent.layout.height; update(); },
      onScrollToTop: () => { following.current = false; update(); },
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => { place.scrollY.current = e.nativeEvent.contentOffset.y; update(); },
    },
  };
}
