import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { parseUnitChecks, type UnitCheckRecord } from './unitCheck';

/**
 * The course units' check results (unitCheck.ts), kept on this phone in the Keychain like Today's plan
 * (planStorage.ts): read once, held here, and every screen showing them follows each save. They aren't
 * in the collection: a check never changes a card, and only this phone's Today asks about them.
 */

const KEY = 'course.checks';

let current: UnitCheckRecord[] | undefined;
const listeners = new Set<(records: UnitCheckRecord[]) => void>();

export async function loadUnitChecks(): Promise<UnitCheckRecord[]> {
  current ??= parseUnitChecks(await SecureStore.getItemAsync(KEY).catch(() => null));
  return current;
}

let queue: Promise<unknown> = Promise.resolve();

/** Changes the results, one change at a time, and tells everything showing them. A failed save keeps the change for this run. */
export function updateUnitChecks(change: (records: UnitCheckRecord[]) => UnitCheckRecord[]): Promise<void> {
  const next = queue.then(async () => {
    const changed = change(await loadUnitChecks());
    current = changed;
    for (const l of listeners) l(changed);
    await SecureStore.setItemAsync(KEY, JSON.stringify(changed)).catch(() => undefined);
  });
  queue = next.catch(() => undefined);
  return next;
}

/** The results as they are now, following every change; empty until they've been read. */
export function useUnitChecks(): UnitCheckRecord[] {
  const [records, setRecords] = useState<UnitCheckRecord[]>(current ?? []);
  useEffect(() => {
    let live = true;
    loadUnitChecks().then((r) => { if (live) setRecords(r); });
    listeners.add(setRecords);
    return () => { live = false; listeners.delete(setRecords); };
  }, []);
  return records;
}

/** Whether the results have been read, so a screen that waits for them (Today) doesn't draw before they're in. */
export function useUnitChecksLoaded(): boolean {
  const [loaded, setLoaded] = useState(current !== undefined);
  useEffect(() => {
    let live = true;
    loadUnitChecks().then(() => { if (live) setLoaded(true); });
    return () => { live = false; };
  }, []);
  return loaded;
}
