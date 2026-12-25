import React from 'react';
import { View } from 'react-native';
import { ghostWords, nothing } from '../../core/ghost';
import type { Form, GlossLanguage } from '../../reader/api';
import { scaledFontSize } from '../../reader/fonts';
import { glossInfo } from '../../reader/languages';
import { prefs } from '../../reader/storage';
import { Block, Ghost, Real } from '../Ghost';
import { Text } from '../kit';
import { hairline, radius, readable, space, type, useTheme } from '../theme';
import { PlayerBar } from './PlayerBar';
import { TintPill } from './PracticeWordPill';
import { ChipRow, LineLink, LinePlay } from './ReaderParts';
import { CHARACTER_SIZE } from './ReadSpeaker';

/** What a word has over its letters' line: its padding and the border it's underlined with (WordView). */
const WORD_ROOM = 4.5;
const LINES = [26, 48, 18, 40, 30, 52];

/**
 * A text while it opens, on the reader's page: its title, its practice words, then a dialogue's lines, or a story's
 * paragraphs. `title` and `topic` where the list it was opened from gave them.
 */
export function ReaderSkeleton({ language, form, title, topic }: { language: GlossLanguage; form: Form; title?: string; topic?: string }) {
  const c = useTheme();
  const info = glossInfo(language);
  const fontSize = scaledFontSize(info.fontSize, prefs().textSize);
  const words = { fontSize, lineHeight: fontSize * info.lineHeight + WORD_ROOM, color: c.text };
  const story = form === 'story' && prefs().paragraphs;
  const titleLine = <Text style={{ ...type.cardBack, fontWeight: '700', color: c.text }}>{title ?? ghostWords(16, language)}</Text>;
  const topicLine = <Text style={{ ...type.subhead, color: c.textSecondary }}>{topic ?? ghostWords(22)}</Text>;
  return (
    <Ghost style={{ ...readable, flex: 1, overflow: 'hidden' }}>
      <View style={{ paddingHorizontal: space.l, paddingTop: space.xl, paddingBottom: space.l, gap: space.l }}>
        <View style={{ gap: space.xs }}>
          {title ? <Real>{titleLine}</Real> : titleLine}
          {topic ? <Real>{topicLine}</Real> : topicLine}
        </View>
        <ChipRow label="Practice words">
          {[6, 9, 5].map((n) => <TintPill key={n} text={ghostWords(n, language)} bg={c.accentFill} fg={c.accentInk} />)}
        </ChipRow>
      </View>
      {story ? [150, 210, 170].map((n) => (
        <View key={n} style={{ paddingHorizontal: space.l, paddingBottom: space.l }}><Text style={words}>{ghostWords(n, language)}</Text></View>
      )) : LINES.map((n) => (
        <View key={n} style={{ flexDirection: 'row', gap: space.m, paddingHorizontal: space.l, paddingVertical: space.m, borderBottomWidth: hairline, borderBottomColor: c.border }}>
          {form === 'story' ? null : (
            <View style={{ paddingTop: Math.max(0, (words.lineHeight - CHARACTER_SIZE) / 2) }}>
              <Block style={{ width: CHARACTER_SIZE, height: CHARACTER_SIZE, borderRadius: radius.pill }} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={words}>{ghostWords(n, language)}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
              <LineLink label="Translation" accessibilityLabel="" onPress={nothing} />
              <LineLink label="Explain" accessibilityLabel="" onPress={nothing} />
            </View>
          </View>
          <LinePlay playing={false} accessibilityLabel="" onPress={nothing} />
        </View>
      ))}
    </Ghost>
  );
}

/** The player under it, faint: nothing to play yet. */
export function PlayerBarSkeleton({ slowOffered, skippable }: { slowOffered: boolean; skippable: boolean }) {
  return (
    <Ghost quiet>
      <PlayerBar playing={false} loading={false} current={null} total={12} skippable={skippable} onSkip={nothing} onSeekLine={nothing} rate={1} slowOffered={slowOffered} repeat={1} played={0} loopText={false} breaking={false} silentLine={null} onToggle={nothing} onRate={nothing} onRepeat={nothing} onLoop={nothing} onStartOver={nothing} rec={null} />
    </Ghost>
  );
}
