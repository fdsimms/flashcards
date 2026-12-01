import { useMemo } from 'react';
import { tapGuard } from '../core/tapGuard';

/** Wraps a press that opens a screen so a double tap opens it once (`tapGuard`). */
export function useOpenOnce<A extends unknown[]>(open: (...args: A) => void): (...args: A) => void {
  const ok = useMemo(() => tapGuard(), []);
  return (...args: A) => { if (ok()) open(...args); };
}
