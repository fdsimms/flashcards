import React from 'react';
import { View } from 'react-native';
import { exampleParts, type GrammarPointInfo } from '../../core/grammar';
import type { Language } from '../../reader/api';
import { shownStress } from '../../tools/russian/stress';
import { Text } from '../kit';
import { PlayPill } from '../PlayButton';
import { radius, smooth, space, type, useTheme } from '../theme';

/** What a grammar point does, as a heading, and its example in a box under it with a button to hear it where a voice can say it. */
export function GrammarNote({ point, onPlay }: { point: GrammarPointInfo; onPlay: (text: string, language: Language) => void }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.m }}>
      <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text }}>{point.note}</Text>
      {exampleParts(point).map((part) => (
        <View key={part.text} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, backgroundColor: c.fill, borderRadius: radius.l, ...smooth, padding: space.l }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text selectable style={{ ...type.deckName, color: c.text }}>{point.written ? part.text : shownStress(point.language, part.text, point.id)}</Text>
            {part.english ? <Text selectable style={{ ...type.subhead, color: c.textSecondary }}>{part.english}</Text> : null}
          </View>
          {part.playable ? <PlayPill raised label="Play the example" onPlay={() => onPlay(part.text, point.language)} /> : null}
        </View>
      ))}
    </View>
  );
}
