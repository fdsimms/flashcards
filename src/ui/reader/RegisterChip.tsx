import React from 'react';
import { View } from 'react-native';
import { Text } from '../kit';
import { registerLabel } from '../../reader/register';
import { radius, space, type, useTheme } from '../theme';

/**
 * The register a line was written in, at the end of its buttons (or, with `inline`, beside a word's
 * title, where it sits after the text before it instead of at the row's end). The register is
 * Claude's, kept with the line, and only shown: nothing here grades a word or touches a card.
 * Nothing for a text from before registers.
 */
export function RegisterChip({ register, inline = false, filled = false }: { register: string | undefined; inline?: boolean; /** On the line playing, whose row is already this chip's own color. */ filled?: boolean }) {
  const c = useTheme();
  const label = registerLabel(register);
  if (!label) return null;
  return (
    <View
      accessible
      accessibilityLabel={`Register: ${label}`}
      style={{ marginLeft: inline ? 0 : 'auto', alignSelf: 'center', backgroundColor: filled ? c.surface : c.fill, borderRadius: radius.pill, paddingHorizontal: space.m, paddingVertical: space.xs }}
    >
      <Text style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary }}>{label}</Text>
    </View>
  );
}
