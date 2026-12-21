import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl } from 'react-native';
import { haptic } from '../haptics';
import { useTheme } from '../theme';

/** How long after a pull opens the search the spinner is put away, out of sight behind it. */
const SPINNER_MS = 400;

/**
 * Pulling a tab down opens the search. Give the returned element to the tab's ScrollView as
 * `refreshControl`. iOS only takes another pull after `refreshing` has gone true and back to false.
 * `off` keeps the control mounted (one added or removed moves the content) and opens nothing, for
 * Decks while its rows are being dragged.
 */
export function usePullToSearch(off = false) {
  const router = useRouter();
  const c = useTheme();
  const [pulled, setPulled] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const open = useCallback(() => {
    setPulled(true);
    if (!off) {
      haptic.tap();
      router.push('/spotlight');
    }
    timer.current = setTimeout(() => setPulled(false), off ? 0 : SPINNER_MS);
  }, [router, off]);
  return <RefreshControl refreshing={pulled} onRefresh={open} tintColor={c.textSecondary} />;
}
