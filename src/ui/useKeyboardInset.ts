import { useEffect, useState } from 'react';
import { Keyboard, LayoutAnimation, Platform } from 'react-native';

/**
 * The keyboard's height while it is up, else 0, for a screen that pads itself by it (a footer
 * with a typing box). The change is laid out with the keyboard's own duration and curve:
 * without that the padding lands in one frame while the keyboard is still sliding, and the
 * card shrinks and its content re-centers in a visible jump. `maxDuration` (ms) caps that
 * animation for a screen where the keyboard comes up on every question and the full slide reads as slow.
 * `animate: false` skips the animation and applies the padding in one frame: on a plain View under the native
 * stack, a button under the animated footer didn't receive its first tap (WaniKani's Check).
 */
export function useKeyboardInset(maxDuration?: number, animate = true) {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const move = (height: number, duration: number) => {
      if (animate && Platform.OS === 'ios' && duration > 0) {
        LayoutAnimation.configureNext({ duration: maxDuration ? Math.min(duration, maxDuration) : duration, update: { type: LayoutAnimation.Types.keyboard } });
      }
      setInset(height);
    };
    const show = Keyboard.addListener('keyboardWillShow', (e) => move(e.endCoordinates.height, e.duration));
    const hide = Keyboard.addListener('keyboardWillHide', (e) => move(0, e.duration));
    return () => { show.remove(); hide.remove(); };
  }, [maxDuration, animate]);
  return inset;
}
