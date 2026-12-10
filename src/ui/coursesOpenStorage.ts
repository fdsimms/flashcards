import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useState } from 'react';

/**
 * Whether Today's Courses section is open, kept on this phone in the Keychain like the other settings of its own
 * (fromZeroStorage.ts). Open until the learner closes it. Read once, then held here, so Today can wait for it
 * (`loaded`) and the section never draws open and then closes.
 */

const KEY = 'today.coursesOpen';

let current: boolean | undefined;
const listeners = new Set<(open: boolean) => void>();

async function load(): Promise<boolean> {
  current ??= (await SecureStore.getItemAsync(KEY).catch(() => null)) !== 'closed';
  return current;
}

/** Whether the section is open, following every change, and whether that has been read yet. */
export function useCoursesOpen(): { open: boolean; loaded: boolean; toggle: () => void } {
  const [open, setOpen] = useState(current ?? true);
  const [loaded, setLoaded] = useState(current !== undefined);
  useEffect(() => {
    let live = true;
    load().then((o) => { if (live) { setOpen(o); setLoaded(true); } });
    listeners.add(setOpen);
    return () => { live = false; listeners.delete(setOpen); };
  }, []);
  // A failed save keeps the change for this run, as the other settings of its own do.
  const toggle = useCallback(() => {
    const next = !(current ?? true);
    current = next;
    for (const l of listeners) l(next);
    SecureStore.setItemAsync(KEY, next ? 'open' : 'closed').catch(() => undefined);
  }, []);
  return { open, loaded, toggle };
}
