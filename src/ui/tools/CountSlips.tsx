import React from 'react';
import { View } from 'react-native';
import { Text } from '../kit';
import { radius, smooth, space, type, useTheme } from '../theme';

/** Thai words side by side, each on a slip with what it is under it. `marked`: the one it's about. */
export function CountSlips({ slips }: { slips: readonly { word: string; under: string; marked?: boolean }[] }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.s }}>
      {slips.map(({ word, under, marked }) => (
        <View key={word} accessible style={{ minWidth: 76, alignItems: 'center', paddingVertical: space.s, paddingHorizontal: space.m, borderRadius: radius.m, ...smooth, backgroundColor: marked ? c.accentFill : c.fill }}>
          <Text accessibilityLanguage="th-TH" style={{ ...type.title, fontWeight: '600', color: c.text }}>{word}</Text>
          <Text style={{ ...type.footnote, color: marked ? c.accentInk : c.textSecondary }}>{under}</Text>
        </View>
      ))}
    </View>
  );
}
