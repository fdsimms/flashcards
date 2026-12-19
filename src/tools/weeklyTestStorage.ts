import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { parseTestPrefs, parseTestResults, withResult, type TestPrefs, type TestResult } from './weeklyTest';

/**
 * The weekly test's settings and results (weeklyTest.ts), kept on this phone in the Keychain like the unit checks'
 * (unitCheckStorage.ts): read once, held here, and every screen showing them follows each change. They aren't in the
 * collection: a test never changes a card.
 */

const PREFS_KEY = 'weeklyTest.prefs';
const RESULTS_KEY = 'weeklyTest.results';

export interface TestState { prefs: TestPrefs; results: TestResult[] }

let current: TestState | undefined;
let loading: Promise<TestState> | undefined;
const listeners = new Set<(s: TestState) => void>();

export function loadWeeklyTests(): Promise<TestState> {
  if (current) return Promise.resolve(current);
  loading ??= Promise.all([SecureStore.getItemAsync(PREFS_KEY).catch(() => null), SecureStore.getItemAsync(RESULTS_KEY).catch(() => null)])
    .then(([p, r]) => {
      current ??= { prefs: parseTestPrefs(p), results: parseTestResults(r) };
      return current;
    });
  return loading;
}

const tell = (s: TestState) => { for (const l of listeners) l(s); };

/** Saves the settings, throwing when the Keychain won't take them. */
export async function saveTestPrefs(prefs: TestPrefs): Promise<void> {
  const was = await loadWeeklyTests();
  await SecureStore.setItemAsync(PREFS_KEY, JSON.stringify(prefs));
  current = { ...(current ?? was), prefs };
  tell(current);
}

let queue: Promise<unknown> = Promise.resolve();

/** Keeps a week's first try; a week already taken keeps the one it has. A failed save keeps it for this run. */
export function recordTestResult(result: TestResult): Promise<void> {
  const next = queue.then(async () => {
    const was = await loadWeeklyTests();
    const results = withResult(was.results, result);
    current = { ...was, results };
    tell(current);
    await SecureStore.setItemAsync(RESULTS_KEY, JSON.stringify(results)).catch(() => undefined);
  });
  queue = next.catch(() => undefined);
  return next;
}

/** The settings and results as they are now, following every change; undefined until they've been read. */
export function useWeeklyTests(): TestState | undefined {
  const [state, setState] = useState<TestState | undefined>(current);
  useEffect(() => {
    let live = true;
    loadWeeklyTests().then((s) => { if (live) setState(s); });
    listeners.add(setState);
    return () => { live = false; listeners.delete(setState); };
  }, []);
  return state;
}
