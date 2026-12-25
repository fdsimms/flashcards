import React from 'react';
import { View } from 'react-native';
import type { Word } from '../../reader/api';
import { Block, useGhost } from '../Ghost';
import { haptic } from '../haptics';
import { Tappable, Text } from '../kit';
import { radius, space, type, useTheme } from '../theme';

/**
 * A practice word as a pill: bold gold on a gold tint, the same in the reader and on the Read tab;
 * on a series' book, white on a darker patch of its cover. With `onPress` it opens the word's meaning (given where it was tapped, to place the
 * popover), and is ringed while that's open (`selected`), as a tapped word is in a text; without, a server that sent no practice words, it's only shown.
 */
export function PracticeWordPill({ word, selected, onPress }: { word: string; selected: boolean; onPress?: (x: number, y: number) => void }) {
  const c = useTheme();
  const pill = <TintPill text={word} bg={c.accentFill} fg={c.accentInk} />;
  if (!onPress) return pill;
  return (
    <Tappable
      onPress={(e) => { haptic.tap(); onPress(e.nativeEvent.pageX, e.nativeEvent.pageY); }}
      accessibilityRole="button"
      accessibilityLabel={`Meaning of ${word}`}
      // The pill is shorter than a full tap target; this makes up the rest.
      hitSlop={{ top: space.m, bottom: space.m }}
    >
      {pill}
      {selected ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.pill, borderWidth: 1.5, borderColor: c.accent }} /> : null}
    </Tappable>
  );
}

/**
 * The next episode's practice words under a "Practice words" label, so a bare word at the top of the
 * Read tab or on a series' book says what it is. Each pill opens its meaning when the server sent the word's
 * details (`practice`); a server older than that sends none, and the pills are only shown.
 */
export function PracticeWordRow({ words, practice, tapped, onTap }: {
  words: string[];
  practice?: Word[];
  /** The word whose meaning is open. */
  tapped: Word | null;
  onTap: (word: Word, x: number, y: number) => void;
}) {
  const c = useTheme();
  return (
    <View style={{ gap: 6, paddingTop: space.xs }}>
      <Text style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary }}>Practice words</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {words.map((w) => {
          const word = practice?.find((p) => p.text === w);
          return <PracticeWordPill key={w} word={w} selected={!!word && word === tapped} onPress={word ? (x, y) => onTap(word, x, y) : undefined} />;
        })}
      </View>
    </View>
  );
}

/** The pill's shape in any pair of colors: the reader's grammar points use it in speaker B's. */
export function TintPill({ text, bg, fg }: { text: string; bg: string; fg: string }) {
  const words = { ...type.subhead, fontWeight: '700', color: fg } as const;
  const pill = { paddingHorizontal: 10, paddingVertical: space.xs, borderRadius: radius.pill };
  if (useGhost()) return <Block style={pill}><Text style={words}>{text}</Text></Block>;
  return <Text style={{ ...words, backgroundColor: bg, ...pill, overflow: 'hidden' }}>{text}</Text>;
}
