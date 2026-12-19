import React from 'react';
import { View } from 'react-native';
import { showActionSheet } from './actionSheet';
import type { MissReason } from '../core/misses';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { radius, smooth, space, type, useTheme } from './theme';

/**
 * Asks what went wrong on an Again (src/core/misses.ts) and answers Again with that reason. A plain Again is still one tap
 * on the button; this opens from pressing and holding it, or from More's "Again, and say what went wrong". The reason
 * never changes the rating.
 */
export function askMissReason(reasons: MissReason[], onAnswer: (miss?: string) => void): void {
  haptic.tap();
  const options = [...reasons.map((r) => r.label), 'Cancel'];
  showActionSheet(
    { title: 'Again', message: 'What went wrong?', options, cancelButtonIndex: options.length - 1 },
    (i) => { if (i < reasons.length) onAnswer(reasons[i].key); },
  );
}

/** The line under a card's front when an earlier answer chose a reason: "Last time: tone was wrong". */
export function MissReminder({ text }: { text: string }) {
  const c = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={text}
      style={{
        alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.s, ...smooth,
        borderRadius: radius.m, ...smooth, backgroundColor: c.highlight, paddingHorizontal: space.m, paddingVertical: space.s,
      }}
    >
      <Icon name="exclamationmark.circle.fill" size={16} color={c.warning} />
      <Text style={{ ...type.callout, color: c.warning, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}
