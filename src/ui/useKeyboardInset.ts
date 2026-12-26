import { useEffect, useState, type RefObject } from 'react';
import { Keyboard, LayoutAnimation, Platform } from 'react-native';
import { space } from './theme';

/**
 * The keyboard's height while it is up, else 0, for a screen that pads itself by it (a footer
 * with a typing box). The change is laid out with the keyboard's own duration and curve:
 * without that the padding lands in one frame while the keyboard is still sliding, and the
 * card shrinks and its content re-centers in a visible jump. `maxDuration` (ms) caps that
 * animation for a screen where the keyboard comes up on every question and the full slide reads as slow.
 * `animate: false` skips the animation and applies the padding in one frame: on a plain View under the native
 * stack, a button under the animated footer didn't receive its first tap (WaniKani's Check).
 * `reserved`: a height the screen already laid out before the keyboard showed (`useReservedKeyboard`). A keyboard
 * that comes up to it, or not yet that far, changes nothing, so no animation is set up to catch some other change.
 */
export function useKeyboardInset(maxDuration?: number, animate = true, reserved?: RefObject<number>) {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const move = (height: number, duration: number) => {
      const laidOut = !!reserved?.current && height > 0 && height < reserved.current + 1;
      if (animate && !laidOut && Platform.OS === 'ios' && duration > 0) {
        LayoutAnimation.configureNext({ duration: maxDuration ? Math.min(duration, maxDuration) : duration, update: { type: LayoutAnimation.Types.keyboard } });
      }
      setInset(height);
    };
    const show = Keyboard.addListener('keyboardWillShow', (e) => move(e.endCoordinates.height, e.duration));
    const hide = Keyboard.addListener('keyboardWillHide', (e) => move(0, e.duration));
    return () => { show.remove(); hide.remove(); };
  }, [maxDuration, animate, reserved]);
  return inset;
}

/**
 * How far to pad a screen whose footer holds a typing box and its button, for a keyboard `keyboard` tall:
 * the keyboard covers the home indicator area the footer already leaves (`bottomInset`), so that much
 * isn't added twice, plus a gap. Flush against the keyboard, the button's first tap after typing went to
 * the keyboard instead (WaniKani's Check did nothing and didn't even press), while the same button worked
 * once nothing had been typed.
 */
export function keyboardPadding(keyboard: number, bottomInset: number) {
  return keyboard > 0 ? Math.max(0, keyboard - bottomInset) + space.m : 0;
}
