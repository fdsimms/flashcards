import { useEffect, useState } from 'react';
import { FETCH_SHOWN_AFTER_MS } from '../core/sounding';

/** `on` once it has lasted `FETCH_SHOWN_AFTER_MS`, so a wait that's over at once (the next line, fetched while the last one played) never flashes a spinner. */
export function useLasting(on: boolean): boolean {
  const [lasted, setLasted] = useState(false);
  useEffect(() => {
    if (!on) return undefined;
    const timer = setTimeout(() => setLasted(true), FETCH_SHOWN_AFTER_MS);
    return () => { clearTimeout(timer); setLasted(false); };
  }, [on]);
  return on && lasted;
}
