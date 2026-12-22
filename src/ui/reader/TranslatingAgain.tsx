import React from 'react';
import { View } from 'react-native';
import { ProgressBar, Text } from '../kit';
import { space, type, useTheme } from '../theme';

/** How far Translate again has got, in one line and a bar over the transcript (Watch). */
export function TranslatingAgain({ done, total }: { done: number; total: number }) {
  const c = useTheme();
  const count = `${done} of ${total} lines`;
  return (
    <View style={{ paddingHorizontal: space.l, paddingBottom: space.s, gap: space.xs }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space.m }}>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>Translating again</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{count}</Text>
      </View>
      <ProgressBar value={total ? done / total : 0} label={`Translating again, ${count}`} />
    </View>
  );
}
