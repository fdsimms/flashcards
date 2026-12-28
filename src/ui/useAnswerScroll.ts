import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';

/**
 * Brings the answer into view on a card that draws it under its front in one ScrollView: a long front
 * otherwise leaves the answer wholly below the fold, and Show answer looks like it did nothing. A
 * template card does the same from its page (`showAnswer` in src/core/template.ts).
 *
 * `mark` goes on the divider above the answer and `scrollProps` on the ScrollView. It scrolls until the
 * divider is `clearance` from the top; iOS stops at the end of the content, so a short answer only
 * scrolls as far as it needs. A touch on the card ends it, so editing the answer doesn't jump; `stop` ends it for a
 * scroll the screen starts itself (a jump pill). A new `face`, or the front again, starts at the top.
 *
 * `place` says where to scroll for a divider at `y`, on a card with more than `clearance` to keep clear (Review's pinned word).
 * `again` redoes the scroll when that room changes.
 */
export function useAnswerScroll(scroll: RefObject<ScrollViewInstance | null>, face: string | undefined, answered: boolean, clearance: number, place?: (y: number, to: (top: number) => void) => void) {
  const divider = useRef<ViewInstance>(null);
  const touched = useRef(false);
  useLayoutEffect(() => {
    touched.current = false;
    if (!answered) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [scroll, face, answered]);
  const show = useCallback(() => {
    const content = scroll.current?.getInnerViewRef();
    if (touched.current || !content) return;
    const to = (top: number) => scroll.current?.scrollTo({ y: Math.max(0, top), animated: true });
    divider.current?.measureLayout(content, (_x, y) => (place ? place(y, to) : to(y - clearance)));
  }, [scroll, clearance, place]);
  return {
    again: show,
    mark: { ref: divider, onLayout: show },
    // The room changes as the footer's buttons and the counts swap on Show answer.
    scrollProps: { onLayout: show, onTouchStart: () => { touched.current = true; } },
    stop: () => { touched.current = true; },
  };
}
