import { Platform } from 'react-native';
import type { Colors } from './theme';

/**
 * The header button that finishes what a screen is for (Done, Save), filled like a main button on the card
 * table and its paper: spread into its `Stack.Toolbar.Button`. iOS fills a header button from iOS 26; before it
 * there is no fill for the light words to be on, so the button stays as the system draws it.
 */
export function headerDone(c: Colors) {
  if (!c.cards || Platform.OS !== 'ios' || Number.parseInt(String(Platform.Version), 10) < 26) return {};
  return { variant: 'prominent', tintColor: c.button, style: { color: c.onButton } } as const;
}
