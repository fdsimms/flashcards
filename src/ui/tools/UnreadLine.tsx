import React from 'react';
import { View } from 'react-native';
import { controlFill, radius, space, useTheme } from '../theme';

/** Three gray bars, about a short sentence, where a line's text shows once it has been answered. */
export function UnreadLine({ height }: { /** The line's own height, so the bubble doesn't grow when the text takes their place. */ height: number }) {
  const c = useTheme();
  return (
    <View accessible accessibilityLabel="The text shows once you've answered." style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: height }}>
      {[74, 46, 44].map((width, i) => <View key={i} style={{ width, height: 12, flexShrink: 1, borderRadius: radius.pill, backgroundColor: controlFill(c) }} />)}
    </View>
  );
}
