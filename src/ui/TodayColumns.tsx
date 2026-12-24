import React, { useState } from 'react';
import { View } from 'react-native';
import { READABLE_WIDTH, twoColumnsFit } from '../core/wide';
import { space } from './theme';

/**
 * Today's content, in one column or two: the table (the card on top and today's plan), then the sheet with
 * the decks and the rest. On a screen with room for two (`twoColumnsFit`, by the width Today has, which the
 * iPad's sidebar takes some of), the sheet lies beside the table instead of under it.
 */
export function TodayColumns({ table, sheet }: { table: React.ReactNode; sheet: React.ReactNode }) {
  const [width, setWidth] = useState(0);
  const two = twoColumnsFit(width);
  const column = two ? { flex: 1, maxWidth: READABLE_WIDTH } as const : { width: '100%', maxWidth: READABLE_WIDTH, alignSelf: 'center' } as const;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ width: '100%', gap: space.l, ...(two ? { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', paddingRight: space.l } : null) }}>
      <View style={column}>{table}</View>
      <View style={two ? { ...column, paddingTop: space.l } : column}>{sheet}</View>
    </View>
  );
}
