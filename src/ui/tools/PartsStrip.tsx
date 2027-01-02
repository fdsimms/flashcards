import React from 'react';
import { View } from 'react-native';
import { Meter, Text } from '../kit';
import { space, type, useTheme } from '../theme';

/** How far a lesson or a drill with the tutor has got, over the picture: a bar for each part, `done` from 0 to 1, and what the one going on is called. */
export function PartsStrip({ parts, at, name, label }: { parts: readonly { done: number }[]; at: number; name: string; /** What VoiceOver says. */ label: string }) {
  const c = useTheme();
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l, paddingVertical: space.s }}>
      <View style={{ flex: 1, flexDirection: 'row', gap: space.xs }}>
        {parts.map((p, i) => <Meter key={i} value={p.done} color={c.accent} style={{ flex: i === at ? 2 : 1, height: 5 }} />)}
      </View>
      <Text style={{ ...type.footnote, fontWeight: '700', color: c.text, maxWidth: '50%' }}>{name}</Text>
    </View>
  );
}
