import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Reanimated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { useReduceMotion } from './motion';
import { smooth, useTheme } from './theme';

/** How long the scroll that lands on something has to finish before it's tinted. */
const SCROLL_TIME = 350;

/**
 * A brief tint over something a screen has just scrolled to, so the eye finds it: `flash` starts it, and `tint` goes
 * last inside the view it covers, over the content, since a background of its own would hide a tint under it.
 * `hold` is how long it stays before it fades (ms).
 */
export function useFlash(hold: number, style: StyleProp<ViewStyle>) {
  const c = useTheme();
  const reduce = useReduceMotion();
  const tint = useSharedValue(0);
  const shown = useAnimatedStyle(() => ({ opacity: tint.value }));
  return {
    // Reduce Motion: the tint shows and goes at once rather than fading.
    flash: () => {
      tint.value = reduce
        ? withSequence(withDelay(SCROLL_TIME, withTiming(1, { duration: 0 })), withDelay(hold + 400, withTiming(0, { duration: 0 })))
        : withSequence(withDelay(SCROLL_TIME, withTiming(1, { duration: 200 })), withDelay(hold, withTiming(0, { duration: 700 })));
    },
    tint: <Reanimated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: c.accentFill, ...smooth }, style, shown]} />,
  };
}
