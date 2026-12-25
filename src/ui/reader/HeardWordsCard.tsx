import React from 'react';
import { ScrollView, View } from 'react-native';
import { heardTitle, type HeardWord } from '../../reader/heardWords';
import { videoLength } from '../../reader/video';
import { Tappable, Text } from '../kit';
import { radius, smooth, space, type, useTheme } from '../theme';

/**
 * Heard in the wild's card at the top of Watch (docs/read-and-listen/architecture.md, "Heard in the
 * wild"): the words the learner started lately that come up in this video or episode, each over
 * the time it first does, in one row that scrolls sideways to the page's edges, so a video with many
 * doesn't push its lines off the screen. A tap goes there and plays from it, as a line's time does.
 */
export function HeardWordsCard({ words, video, times, onJump }: {
  words: readonly HeardWord[];
  video: boolean;
  /** Each line's [start, end] in milliseconds. */
  times: readonly (readonly number[])[];
  onJump: (line: number) => void;
}) {
  const c = useTheme();
  if (!words.length) return null;
  return (
    <View style={{ paddingBottom: space.s, gap: space.m }}>
      <Text accessibilityRole="header" style={{ ...type.headline, color: c.text, paddingHorizontal: space.s }}>{heardTitle(words.length, video)}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -space.m }} contentContainerStyle={{ gap: space.s, paddingHorizontal: space.m + space.s }}>
        {words.map((w) => {
          const at = videoLength((times[w.lines[0]]?.[0] ?? 0) / 1000);
          return (
            <Tappable
              key={w.noteId}
              onPress={() => onJump(w.lines[0])}
              accessibilityRole="button"
              accessibilityLabel={`${w.text}, at ${at}`}
              accessibilityHint="Plays from where it comes up"
              scaleTo={0.94}
              style={{ minWidth: 66, alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.s, paddingHorizontal: space.m + 2, borderRadius: radius.l, ...smooth, backgroundColor: c.accentFill }}
            >
              <Text style={{ ...type.headline, color: c.accentInk }}>{w.text}</Text>
              <Text style={{ ...type.footnote, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{at}</Text>
            </Tappable>
          );
        })}
      </ScrollView>
    </View>
  );
}
