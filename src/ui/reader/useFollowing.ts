import { useRef } from 'react';

/**
 * Whether a text's lines are where the app scrolled them (`following`), and whether a finger or the glide after
 * it is moving them now (`moving`), for the reader and Watch to say when they scroll on by themselves (`scrollsOn`).
 * Spread `handlers` on the scroll view.
 */
export function useFollowing() {
  const following = useRef(true);
  const moving = useRef(false);
  return {
    following,
    moving,
    handlers: {
      onScrollBeginDrag: () => { following.current = false; moving.current = true; },
      onScrollEndDrag: () => { moving.current = false; },
      onMomentumScrollBegin: () => { moving.current = true; },
      onMomentumScrollEnd: () => { moving.current = false; },
      // A tap on the status bar, which scrolls to the top.
      onScrollToTop: () => { following.current = false; },
    },
  };
}
