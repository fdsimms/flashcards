import { useMemo, useSyncExternalStore } from 'react';
import { resolveFontFace } from '../core/fonts';
import { isInstantLanding, subscribeInstantLanding } from '../core/linkLanding';
import { useFont } from './AppFont';
import { useTheme, type Colors } from './theme';

/**
 * The header's titles, in the app's font and `c`'s ink. A screen on the card table sets them again (`Screen`):
 * the navigator's own are the plain look's, and a style set here replaces the whole of one, its font included.
 */
export function useHeaderTitles(c: Colors) {
  const font = useFont();
  const title = resolveFontFace(font, '600');
  const largeTitle = resolveFontFace(font, '700');
  return useMemo(() => ({
    headerTitleStyle: { color: c.text, ...(title ? { fontFamily: title } : {}) },
    headerLargeTitleStyle: { color: c.text, ...(largeTitle ? { fontFamily: largeTitle } : {}) },
  }), [c.text, title, largeTitle]);
}

/**
 * The native stack's look, shared by the root stack and each tab's own stack. The header is native, so
 * the `Text` patch in AppFont.tsx never reaches it: its titles are given the app's font here. The face is the
 * weight (`resolveFontFace`), so no `fontWeight` is set over it. Call it below `AppFontScope`.
 *
 * While a link from outside is landing, screens come and go without sliding (`linkLanding.ts`).
 */
export function useStackScreenOptions() {
  const c = useTheme();
  const titles = useHeaderTitles(c);
  const instant = useSyncExternalStore(subscribeInstantLanding, isInstantLanding);
  return {
    ...(instant ? { animation: 'none' as const } : {}),
    headerTintColor: c.accent,
    ...titles,
    // No headerLargeStyle background: on iOS 26 a background on the large title hides its text.
    contentStyle: { backgroundColor: c.bg },
  };
}
