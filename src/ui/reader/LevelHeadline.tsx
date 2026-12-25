import React from 'react';
import { View } from 'react-native';
import { Unread } from '../Ghost';
import { Text } from '../kit';
import { space, type, useTheme } from '../theme';

/** A section's big number and what it counts, on one line where they fit. */
export function Headline({ figure, of }: { figure: string; of: string }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.s }}>
      <Unread>
        <Text style={{ ...type.largeTitle, color: c.text, fontVariant: ['tabular-nums'] }}>{figure}</Text>
        <Text style={{ ...type.subhead, color: c.textSecondary }}>{of}</Text>
      </Unread>
    </View>
  );
}
