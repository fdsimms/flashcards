import React from 'react';
import { View } from 'react-native';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { Text } from '../kit';
import { PlayPill } from '../PlayButton';
import { radius, smooth, space, type, useTheme } from '../theme';
import type { OnPlay } from './CaseParts';

/** One word of a pattern, with what it is under it. `key` is the word the page is about, in gold. */
export interface Block { text: string; is: string; key?: boolean }

/** A pattern's words in order, each in a box with what it is, what they mean together, and a button to hear them: where a small word sits, and where a classifier goes. */
export function PatternPanel({ language, title, blocks, english, note, onPlay }: {
  language: Language;
  title?: string;
  blocks: readonly Block[];
  /** Left out where English wouldn't say it: the labels under the words do. */
  english?: string;
  note?: string;
  onPlay: OnPlay;
}) {
  const c = useTheme();
  const text = blocks.map((b) => b.text).join('');
  return (
    <View style={{ gap: space.m, backgroundColor: c.fill, borderRadius: radius.l, ...smooth, padding: space.l }}>
      {title ? <Text accessibilityRole="header" style={{ ...type.headline, color: c.text }}>{title}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View accessible accessibilityLabel={blocks.map((b) => `${b.text}, ${b.is}`).join('. ')} style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {blocks.map((b, i) => (
            <View key={i} style={{ alignItems: 'center', gap: 3 }}>
              <View style={{ borderRadius: radius.m, ...smooth, borderWidth: 1, borderColor: b.key ? c.accent : c.border, backgroundColor: b.key ? c.accent : c.surface, paddingHorizontal: space.m, paddingVertical: 2 }}>
                <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.title, color: b.key ? c.onAccent : c.text }}>{b.text}</Text>
              </View>
              <Text style={{ ...type.footnote, color: c.textSecondary }}>{b.is}</Text>
            </View>
          ))}
        </View>
        <PlayPill raised label={`Play "${text}"`} onPlay={() => onPlay(text, language)} />
      </View>
      {english ? <Text style={{ ...type.headline, color: c.text }}>{english}</Text> : null}
      {note ? <Text style={{ ...type.body, color: c.text }}>{note}</Text> : null}
    </View>
  );
}
