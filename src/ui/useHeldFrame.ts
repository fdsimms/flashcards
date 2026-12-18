import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, type LayoutChangeEvent } from 'react-native';

/** Longer than the keyboard's slide (about 250 ms), so the one resize comes after it has finished. */
const SETTLE_MS = 300;

/**
 * For a web view that fills a box whose size animates (the card shrinking as the keyboard comes up).
 * Resizing a web view every frame of that animation makes it lay its page out each time, and the page
 * (a centered column) shows stale or jumping frames: a flicker. So the web view keeps the size it had
 * while the box animates, and takes the new one once, afterwards. Meanwhile `shift` moves it by half
 * the difference, which is how far a centered page's content moves when the box is resized, so the
 * content slides with the keyboard instead of waiting. The box clips what hangs out.
 *
 * `onLayout` goes on the box (it reports the final size at once, while the box is still animating).
 * `size` is undefined until the first layout: the web view fills the box then.
 */
export function useHeldFrame() {
  const [size, setSize] = useState<{ width: number; height: number }>();
  const held = useRef<{ width: number; height: number } | undefined>(undefined);
  const shift = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    const now = held.current;
    if (!now) {
      held.current = { width, height };
      setSize({ width, height });
      return;
    }
    if (width === now.width && Math.abs(height - now.height) < 0.5) return;
    // A different width (a rotation) isn't an animation to hide: take it at once.
    if (width !== now.width) {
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

  useEffect(() => () => clearTimeout(timer.current), []);
  return { size, shift, onLayout };
}
