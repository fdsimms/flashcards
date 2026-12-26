import React from 'react';
import { View } from 'react-native';
import type { FormBandLook } from '../tools/formBand';
import { Text } from './kit';
import { radius, smooth, space, type, useTheme } from './theme';

/** The tense or case being asked, on its own color (formBand.ts). `boxed` where it isn't across a card's top. */
export function FormBand({ band, boxed }: { band: FormBandLook; boxed?: boolean }) {
  const c = useTheme();
  return (
    <View style={{ backgroundColor: c.formBands[band.hue], paddingHorizontal: space.l, paddingVertical: space.m, ...(boxed ? { borderRadius: radius.m, ...smooth } : null) }}>
      <Text accessibilityRole="header" style={{ ...type.headline, color: c.onFormBand, textAlign: 'center' }}>{band.name}</Text>
    </View>
  );
}
