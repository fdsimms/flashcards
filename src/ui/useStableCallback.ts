import { useCallback, useRef } from 'react';

/**
 * A function whose identity never changes but which always runs the latest `fn`, so a memoized row
 * handed it isn't redrawn each time its parent's own callbacks are rebuilt. Don't call the result
 * during render.
 */
export function useStableCallback<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const latest = useRef(fn);
  latest.current = fn;
  return useCallback((...args: A) => latest.current(...args), []);
}
