import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, type LayoutChangeEvent } from 'react-native';

/** Longer than the keyboard's slide (about 250 ms), so the one resize comes after it has finished. */
const SETTLE_MS = 300;

/** How long after being shown a change of size still counts as part of showing it. */
const SHOWING_MS = 100;

/**
 * For a web view that fills a box whose size animates (the card shrinking as the keyboard comes up).
 * Resizing a web view every frame of that animation makes it lay its page out each time, and the page
 * (a centered column) shows stale or jumping frames: a flicker. So the web view keeps the size it had
 * while the box animates, and takes the new one once, afterwards. Meanwhile `shift` moves it by half
 * the difference, which is how far a centered page's content moves when the box is resized, so the
 * content slides with the keyboard instead of waiting. The box clips what hangs out.
 *
 * `onLayout` goes on the box (it reports the final size at once, while the box is still animating); `take`
 * is the same for a size measured by hand (usePageFit).
 * `size` is undefined until the first layout: the web view fills the box then.
 *
 * A `hidden` page, and one only just shown, takes a new size at once. A page loaded ahead can sit in
 * a bigger box than the one it's shown in (Review's, while a native card is up), and holding that
 * size would slide the card's content up as it appears.
 */
export function useHeldFrame(hidden: boolean) {
  const [size, setSize] = useState<{ width: number; height: number }>();
  const held = useRef<{ width: number; height: number } | undefined>(undefined);
  const shift = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Hidden, or shown less than SHOWING_MS ago.
  const unseen = useRef(hidden);
  useLayoutEffect(() => {
    if (hidden) { unseen.current = true; return; }
    const shown = setTimeout(() => { unseen.current = false; }, SHOWING_MS);
    return () => clearTimeout(shown);
  }, [hidden]);

  const take = useCallback((width: number, height: number) => {
    const now = held.current;
    if (!now) {
      held.current = { width, height };
      setSize({ width, height });
      return;
    }
    if (width === now.width && Math.abs(height - now.height) < 0.5) return;
    // A different width (a rotation) isn't an animation to hide, and nobody sees an unseen page move: take it at once.
    if (width !== now.width || unseen.current) {
      clearTimeout(timer.current);
      shift.stopAnimation();
      shift.setValue(0);
      held.current = { width, height };
      setSize({ width, height });
      return;
    }
    Animated.timing(shift, { toValue: (height - now.height) / 2, duration: SETTLE_MS - 50, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      held.current = { width, height };
      // The new size and the end of the shift land in one render, so the content doesn't move.
      shift.setValue(0);
      setSize({ width, height });
    }, SETTLE_MS);
  }, [shift]);
  const onLayout = useCallback((e: LayoutChangeEvent) => take(e.nativeEvent.layout.width, e.nativeEvent.layout.height), [take]);

  useEffect(() => () => clearTimeout(timer.current), []);
  return { size, shift, onLayout, take };
}
