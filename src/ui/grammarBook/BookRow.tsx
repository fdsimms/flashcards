import { useRouter } from 'expo-router';
import React from 'react';
import { View, type StyleProp, type TextStyle } from 'react-native';
import { explanationParagraphs } from '../../core/grammar';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { pageRoute } from '../../tools/grammarBook/book';
import { HoverPressable } from '../hover';
import { Divider, Icon, NavRow, Text } from '../kit';
import { TapSentence } from '../TapSentence';
import { MIN_TAP, space, type, useTheme } from '../theme';

/**
 * A row of the grammar book in a `Group`: what's said (`children`), something at its right (a word's form, a play
 * button), and a chevron where it opens a page. As tall and as far in as a `NavRow`, which it is used for when a line of
 * it is in the language being learned.
 */
export function BookRow({ first, inset = 0, onPress, accessibilityLabel, right, children }: {
  first?: boolean;
  /** How much further in it starts: a page under its chapter. */
  inset?: number;
  onPress?: () => void;
  /** What VoiceOver reads for a row that opens something, in place of its lines one by one. */
  accessibilityLabel?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  const c = useTheme();
  const start = space.l + inset;
  const row = { minHeight: MIN_TAP + space.m, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, paddingLeft: start, paddingRight: space.l } as const;
  const inside = (
    <>
      {first ? null : <Divider inset={start} />}
      <View style={{ flex: 1, gap: 2 }}>{children}</View>
      {right}
      {onPress ? <Icon name="chevron.right" size={14} color={c.textTertiary} weight="semibold" /> : null}
    </>
  );
  if (!onPress) return <View style={row}>{inside}</View>;
  return (
    <HoverPressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => ({ ...row, backgroundColor: pressed ? c.fill : 'transparent' })}>
      {inside}
    </HoverPressable>
  );
}

/** A form with its ending in gold (`endingOf`). */
export function Form({ language, stem, ending, style }: { language: Language; stem: string; ending: string; style?: StyleProp<TextStyle> }) {
  const c = useTheme();
  return (
    <Text accessibilityLanguage={LANGUAGES[language].speech} style={[{ ...type.deckName, fontWeight: '400', color: c.text }, style]}>
      {stem}{ending ? <Text style={{ color: c.accentInk, fontWeight: '700' }}>{ending}</Text> : null}
    </Text>
  );
}

/** Text marked up as an explanation is, its `**words**` in gold. */
export function MarkedText({ text, language, style }: { text: string; language: Language; style?: StyleProp<TextStyle> }) {
  const c = useTheme();
  return (
    <>
      {explanationParagraphs(text).map((runs, i) => (
        <Text key={i} selectable style={[{ ...type.body, color: c.text }, style]}>
          {runs.map((run, j) => (run.language ? <Text key={j} accessibilityLanguage={LANGUAGES[language].speech} style={{ color: c.accentInk, fontWeight: '600' }}>{run.text}</Text> : run.text))}
        </Text>
      ))}
    </>
  );
}

/** A line in the language with its English, its words to tap once Read & Listen has them. `marked` is the part it's there to show. */
export function BookSentence({ language, before = '', marked = '', after = '', english }: { language: Language; before?: string; marked?: string; after?: string; english: string }) {
  const c = useTheme();
  const style: TextStyle = { ...type.deckName, color: c.text };
  const markStyle: TextStyle = { color: c.accentInk };
  const segments = [{ text: before, marked: false }, { text: marked, marked: true }, { text: after, marked: false }].filter((s) => s.text);
  return (
    <View style={{ gap: 2 }}>
      <TapSentence language={language} segments={segments} english={english} style={style} markStyle={markStyle}>
        <Text selectable accessibilityLanguage={LANGUAGES[language].speech} style={style}>
          {segments.map((s, i) => (s.marked ? <Text key={i} style={markStyle}>{s.text}</Text> : s.text))}
        </Text>
      </TapSentence>
      <Text style={{ ...type.subhead, color: c.textSecondary }}>{english}</Text>
    </View>
  );
}

/** A row for a page of the book. */
export function PageRow({ id, name, note, first, onOpen }: { id: string; name: string; note: string; first?: boolean; /** Before the page opens: a sheet or a popup closes itself, since a page can't open over it. */ onOpen?: () => void }) {
  const router = useRouter();
  return <NavRow first={first} label={name} detail={note} onPress={() => { onOpen?.(); router.push(pageRoute(id)); }} />;
}
