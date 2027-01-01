import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { ViewInstance } from 'react-native';
import { PAGE_FIT_TIMEOUT_MS, pageFits } from '../core/pageFit';

/**
 * Holds a page just shown until it's laid out at the height it's shown at (src/core/pageFit.ts). `unfit` is true meanwhile,
 * `heard` takes what the page says its height is, and `take` sizes the web view to the box (useHeldFrame's `onLayout`).
 */
export function usePageFit(hidden: boolean, box: RefObject<ViewInstance | null>, take: (width: number, height: number) => void) {
  const height = useRef<number | undefined>(undefined);
  // The box's height while a page is held back for it.
  const [waiting, setWaiting] = useState<number>();
  const wasHidden = useRef(hidden);
  useLayoutEffect(() => {
    const shown = wasHidden.current && !hidden;
    wasHidden.current = hidden;
    if (!shown) { if (hidden) setWaiting(undefined); return; }
    // Measured here, before the frame is drawn: `onLayout` comes after it, with the old page already on screen.
    box.current?.measure((_x, _y, width, h) => {
      take(width, h);
      if (!pageFits(height.current, h)) setWaiting(h);
    });
  }, [hidden]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (waiting === undefined) return;
    const timer = setTimeout(() => setWaiting(undefined), PAGE_FIT_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
  const heard = (h: number) => {
    height.current = h;
    setWaiting((box) => (box !== undefined && pageFits(h, box) ? undefined : box));
  };
  return { unfit: !hidden && waiting !== undefined, heard };
}
