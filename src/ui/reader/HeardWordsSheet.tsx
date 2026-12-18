import React from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RECENT_DAYS } from '../../core/listenWords';
import { cameUpTitle, placesText, type HeardWord } from '../../reader/heardWords';
import { videoLength } from '../../reader/video';
import { Button, Group, Icon, SectionTitle, SheetHeader, Tappable, Text } from '../kit';
import { hairline, MIN_TAP, radius, space, type, useTheme } from '../theme';

/**
 * Heard in the wild's sheet after Finished in Watch (docs/read-and-listen/architecture.md, "Heard in
 * the wild"): the words the learner started lately that came up, each with what it means and where,
 * and a button that plays the line where it first came up. Shown only when one did. Nothing here
 * changes a card: Close and Done both leave Watch, as Finished does without the sheet.
 */
export function HeardWordsSheet({ words, title, times, playingLine, onPlay, onDone }: {
  words: readonly HeardWord[];
  /** The video's or episode's title. */
  title: string;
  times: readonly (readonly number[])[];
  /** The line playing now, if one of the rows' is. */
  playingLine: number | null;
  onPlay: (line: number) => void;
  onDone: () => void;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const at = (line: number) => videoLength((times[line]?.[0] ?? 0) / 1000);
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onDone} backdropColor={c.bg}>
      <ScrollView
        style={{ flex: 1, backgroundColor: c.bg }}
        contentContainerStyle={{ paddingHorizontal: space.l, paddingTop: space.l, paddingBottom: Math.max(insets.bottom, space.l), gap: space.s }}
      >
        <SheetHeader onClose={onDone}>
          <Text accessibilityRole="header" style={{ ...type.title, color: c.text }}>{cameUpTitle(words.length)}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>{title}</Text>
        </SheetHeader>
        <SectionTitle>{`Started in the last ${RECENT_DAYS} days`}</SectionTitle>
        <Group accessibilityRole="list">
          {words.map((w, i) => {
            const heard = `Heard at ${placesText(w.lines, at)}`;
            const now = playingLine === w.lines[0];
            return (
              <View key={w.noteId} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s + 2, paddingHorizontal: space.l, borderTopWidth: i === 0 ? 0 : hairline, borderTopColor: c.border }}>
                <View style={{ flex: 1, gap: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s, flexWrap: 'wrap' }}>
                    <Text style={{ ...type.reading, fontWeight: '600', color: c.text }}>{w.text}</Text>
                    {w.translit ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{w.translit}</Text> : null}
                  </View>
                  {w.gloss ? <Text style={{ ...type.subhead, color: c.text }}>{w.gloss}</Text> : null}
                  <Text style={{ ...type.footnote, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{heard}</Text>
                </View>
                <Tappable
                  onPress={() => onPlay(w.lines[0])}
                  accessibilityRole="button"
                  accessibilityLabel={now ? 'Pause' : `Hear ${w.text} where it came up`}
                  scaleTo={0.9}
                  style={{ width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: now ? c.accent : c.accentFill }}
                >
                  <Icon name={now ? 'pause.fill' : 'play.fill'} size={16} color={now ? c.onAccent : c.accentInk} />
                </Tappable>
              </View>
            );
          })}
        </Group>
        <Text style={{ ...type.footnote, color: c.textSecondary, paddingHorizontal: space.l }}>
          Play hears the line where it first came up. Hearing a word here doesn't change when its cards are due.
        </Text>
        <View style={{ paddingTop: space.m }}>
          <Button label="Done" onPress={onDone} />
        </View>
      </ScrollView>
    </Modal>
  );
}
