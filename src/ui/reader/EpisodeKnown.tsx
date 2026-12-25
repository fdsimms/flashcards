import React from 'react';
import { View } from 'react-native';
import { coverageNote, percentKnown } from '../../reader/ownText';
import { Help, Meter, Section, Text } from '../kit';
import { space, type, useTheme } from '../theme';

/** How much of an episode the deck knows, large, and what that means for reading it when it's below what's written for the learner. */
export function EpisodeKnown({ coverage }: { coverage: number }) {
  const c = useTheme();
  const note = coverageNote({ coverage });
  return (
    <Section title="Words you know">
      <View style={{ gap: space.s }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.s }} accessible accessibilityLabel={`${percentKnown({ coverage })} of the words in it`}>
          <Text style={{ ...type.largeTitle, color: c.text, fontVariant: ['tabular-nums'] }}>{percentKnown({ coverage })}</Text>
          <Text style={{ ...type.body, color: c.textSecondary }}>of the words in it</Text>
        </View>
        <Meter value={coverage} color={c.accent} />
        {note ? <Help>{note}</Help> : null}
      </View>
    </Section>
  );
}
