import { useRef, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { nearEnd, WINDOW_STEP } from '../core/renderWindow';

/** How many rows of a long list to draw, and the list's `onScroll` that draws more as the end comes near. */
export function useRenderWindow() {
  const [limit, setLimit] = useState(WINDOW_STEP);
  // The limit already grown from, so a run of scroll events adds one step, not one each.
  const grown = useRef(0);
  const onScroll = ({ nativeEvent: e }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (grown.current === limit || !nearEnd(e.contentOffset.y, e.layoutMeasurement.height, e.contentSize.height)) return;
    grown.current = limit;
    setLimit(limit + WINDOW_STEP);
  };
  return { limit, onScroll };
}
