import { useRouter } from 'expo-router';
import React from 'react';
import { Text } from 'react-native';
import { haptic } from './haptics';
import { Icon, Tappable } from './kit';
import { hairline, radius, space, type, useTheme } from './theme';

/**
 * A Norwegian card's tone chip ("Tone 2"): the same pill as the other chips, with an info icon, that opens
 * what the two word tones are (the `norwegian-tones` sheet, NorwegianTonesSheet.tsx).
 */
export function NorwegianToneChip({ chip }: { chip: string }) {
  const c = useTheme();
  const router = useRouter();
  return (
    <Tappable
      onPress={() => { haptic.tap(); router.push('/norwegian-tones'); }}
      accessibilityRole="button"
      accessibilityLabel={chip}
      accessibilityHint="Explains the two Norwegian word tones, with words to hear."
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2, backgroundColor: c.fill, borderWidth: hairline, borderColor: 'transparent', borderStyle: 'solid', borderRadius: radius.pill, paddingHorizontal: space.m - 1, paddingVertical: space.xs }}
    >
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{chip}</Text>
      <Icon name="info.circle" size={13} color={c.accent} />
    </Tappable>
  );
}
