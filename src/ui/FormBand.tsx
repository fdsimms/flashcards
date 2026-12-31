import React from 'react';
import { View } from 'react-native';
import type { FormBandLook } from '../tools/formBand';
import { Text } from './kit';
import { radius, smooth, space, type, useTheme } from './theme';

/**
 * The tense or case being asked, in a box of its own color (formBand.ts), right over the question it's about, so both
 * are read in one look. The owner's choice, 31 December 2026, over a band across the card's top (too far from the
 * word), colored words with no box, and that band with the question moved up under it.
 */
export function FormBand({ band }: { band: FormBandLook }) {
  const c = useTheme();
  return (
    <View style={{ backgroundColor: c.formBands[band.hue], paddingHorizontal: space.l, paddingVertical: space.s, borderRadius: radius.m, ...smooth }}>
      <Text accessibilityRole="header" style={{ ...type.headline, color: c.onFormBand, textAlign: 'center' }}>{band.name}</Text>
    </View>
  );
}
