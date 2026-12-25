import React from 'react';
import { View } from 'react-native';
import { Unread } from './Ghost';
import { Text } from './kit';
import { space, type, useTheme } from './theme';

/**
 * The large figures side by side on a card, each over what it counts: what's due and new in a deck, a new lesson's
 * words, its minutes. `color` is the count's own (due, new), and one at 0 is dimmed. VoiceOver reads `spoken`.
 */
export function CardFigures({ figures, spoken }: { figures: { value: number; label: string; color?: string }[]; spoken: string }) {
  const c = useTheme();
  return (
    <View accessible accessibilityLabel={spoken} style={{ flexDirection: 'row', gap: space.m }}>
      {figures.map((f) => (
        <View key={f.label} style={{ flex: 1, alignItems: 'center' }}>
          <Unread><Text numberOfLines={1} adjustsFontSizeToFit style={{ ...type.figure, color: f.value ? f.color ?? c.text : c.textDim, fontVariant: ['tabular-nums'] }}>{f.value.toLocaleString()}</Text></Unread>
          <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{f.label}</Text>
        </View>
      ))}
    </View>
  );
}
