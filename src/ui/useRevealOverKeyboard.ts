import { useCallback, useRef } from 'react';
import { Keyboard, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { space } from './theme';

/**
 * For something that turns up under the field being typed in, in a ScrollView iOS keeps clear of the keyboard
 * itself (`automaticallyAdjustKeyboardInsets`): that follows the field, not what appears below it, which would be
 * laid out behind the keyboard. Spread `scrollProps` on the ScrollView and give what appears `onLayout={reveal}`.
 */
export function useRevealOverKeyboard() {
  const ref = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const reveal = useCallback((e: LayoutChangeEvent) => {
    const top = Keyboard.metrics()?.screenY;
    if (top === undefined) return;
    (e.currentTarget as unknown as ViewInstance).measureInWindow((_x, y, _w, h) => {
      const hidden = y + h + space.s - top;
      if (hidden > 0) ref.current?.scrollTo({ y: offset.current + hidden, animated: true });
    });
  }, []);
  return {
    reveal,
    scrollProps: {
      ref,
      scrollEventThrottle: 16,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => { offset.current = e.nativeEvent.contentOffset.y; },
    },
  };
}
