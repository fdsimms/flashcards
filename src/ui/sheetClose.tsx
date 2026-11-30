import { Stack } from 'expo-router';
import React from 'react';
import { haptic } from './haptics';

/**
 * The × at the right of a sheet's header, for a sheet that only shows something (How it's said, Offline):
 * it has no footer button or Cancel to close it, and swiping down alone isn't obvious. A plain function
 * called for `Screen`'s `toolbar`, not a component, because `Stack.Toolbar` drops any other child.
 */
export function sheetClose(onClose: () => void) {
  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Button icon="xmark" accessibilityLabel="Close" onPress={() => { haptic.tap(); onClose(); }} />
    </Stack.Toolbar>
  );
}
