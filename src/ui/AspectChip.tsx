import React from 'react';
import { View } from 'react-native';
import type { Aspect } from '../core/aspectTags';
import { Text } from './kit';
import { aspectColor, hairline, radius, smooth, space, type, useTheme } from './theme';

/**
 * A Russian or Polish verb's aspect, as a chip with a dot in its color: on a word card's answer, and beside
 * a sentence to say whose English could be either aspect (a frame's, `FrameView.aspect`).
 */
export function AspectChip({ aspect }: { aspect: Aspect }) {
  const c = useTheme();
  const ink = aspectColor(c, aspect);
  return (
    // The same hairline edge as a card's other chips, clear, so none is a different size.
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2, backgroundColor: c.fill, borderWidth: hairline, borderColor: 'transparent', borderRadius: radius.pill, ...smooth, paddingHorizontal: space.m - 1, paddingVertical: space.xs }}>
      <View style={{ width: 8, height: 8, borderRadius: radius.pill, backgroundColor: ink }} />
      <Text style={{ ...type.footnote, color: ink }}>{aspect}</Text>
    </View>
  );
}
