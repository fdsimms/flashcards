import { useEffect, useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance } from 'react-native';
import { lineSide, scrollsOn, type Box } from '../../reader/follow';
import { space } from '../theme';
import { useFollowing } from './useFollowing';
import { useKeepPlace } from './useKeepPlace';

/**
 * Watch's lines on screen: the line being said stays in view, a little below the top, until it's scrolled away
 * from (`scrollsOn`); English doesn't lose the place (useKeepPlace), and `side` says which way the line lies once
 * it's been scrolled out of view, for the button that goes back to it (ReaderJumpToLine).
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
  const lies = useRef(side);
  // While they're where the app scrolled them, or on their way, there's nothing to go back to.
  const { following, moving, handlers } = useFollowing();
  const now = useRef({ line, off: false });
  now.current = { line, off: hidden || covered };

  const update = () => {
    const box = now.current.off || following.current ? undefined : place.boxes.current[now.current.line];
    const next = box && place.viewHeight.current ? lineSide(box, place.scrollY.current, place.viewHeight.current) : null;
    lies.current = next;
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
    const off = hidden || covered;
    if (off) moving.current = false;
    if (line >= 0 && !off && !still() && scrollsOn(moving.current, lies.current)) follow(); else update();
  }, [line, hidden, covered]); // eslint-disable-line react-hooks/exhaustive-deps -- when the line or what's over it changes, and not when a phrase lets go

  return {
    side,
    /** Scrolls back to the line being said. */
    follow,
    /** Call when a line is asked for: the lines go to it, wherever they were scrolled. */
    resume: () => { following.current = true; update(); },
    /** Call before English is shown or hidden. */
    hold: () => place.hold(now.current.line),
    rowRef: place.rowRef,
    /** A row's place among the lines, as it's laid out. */
    onBox: (row: number, box: Box) => { place.boxes.current[row] = box; if (row === now.current.line) update(); },
    scrollProps: {
      ...handlers,
      ref: scroller,
      scrollEventThrottle: 100,
      onLayout: (e: LayoutChangeEvent) => { place.viewHeight.current = e.nativeEvent.layout.height; update(); },
      onScrollToTop: () => { handlers.onScrollToTop(); update(); },
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => { place.scrollY.current = e.nativeEvent.contentOffset.y; update(); },
    },
  };
}
