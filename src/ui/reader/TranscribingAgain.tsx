import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { TRANSCRIBE_TIME } from '../../reader/podcasts';
import { Text } from '../kit';
import { space, type, useTheme } from '../theme';

/** Over the transcript while Azure transcribes an episode again (Watch). TranslatingAgain takes its place once the new lines are in. */
export function TranscribingAgain() {
  const c = useTheme();
  return (
    <View accessible style={{ paddingHorizontal: space.l, paddingBottom: space.s, flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <ActivityIndicator size="small" color={c.textSecondary} />
      <View style={{ flex: 1 }}>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>Transcribing again</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{TRANSCRIBE_TIME}</Text>
      </View>
    </View>
  );
}
