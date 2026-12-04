import React from 'react';
import { View } from 'react-native';
import { Icon, Text, TextButton } from './kit';
import { radius, space, type, useTheme } from './theme';

/**
 * Above the card while Auto Advance is on (useAutoAdvance.ts): the seconds left on this side, or the
 * reminder its action shows, and Stop.
 */
export function AutoAdvanceChip({ secsLeft, reminder, onStop }: { secsLeft: number | undefined; reminder: string | undefined; onStop: () => void }) {
  const c = useTheme();
  const text = reminder ?? (secsLeft !== undefined ? `Auto Advance · ${secsLeft}s` : 'Auto Advance');
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: space.s, marginTop: space.s, paddingLeft: space.m, paddingRight: space.xs, borderRadius: radius.l, backgroundColor: c.accentFill }}
    >
      <Icon name="forward.end.alt" size={13} color={c.accentInk} />
      <Text style={{ ...type.subhead, color: c.accentInk, fontVariant: ['tabular-nums'] }}>{text}</Text>
      <TextButton label="Stop" accessibilityLabel="Stop Auto Advance" onPress={onStop} />
    </View>
  );
}
