import React from 'react';
import { View } from 'react-native';
import { RECENT_DAYS } from '../../core/listenWords';
import { heardTitle, type HeardWord } from '../../reader/heardWords';
import { videoLength } from '../../reader/video';
import { Tappable, Text } from '../kit';
import { radius, space, type, useTheme } from '../theme';

/**
 * Heard in the wild's card at the top of Watch (docs/read-and-listen/architecture.md, "Heard in the
 * wild"): the words the learner started lately that come up in this video or episode, each with
 * where it first does. A tap goes there and plays from it, as a line's time does.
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
    <View style={{ padding: space.m, borderRadius: radius.m, backgroundColor: c.surface, gap: space.s }}>
      <View style={{ gap: 2 }}>
        <Text style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{heardTitle(words.length, video)}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{`Words you started in the last ${RECENT_DAYS} days. Tap one to go to it.`}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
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
              style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.xs, paddingVertical: space.xs, paddingHorizontal: space.s + 2, borderRadius: radius.pill, backgroundColor: c.accentFill }}
            >
              <Text style={{ ...type.callout, fontWeight: '600', color: c.accentInk }}>{w.text}</Text>
              <Text style={{ ...type.caption, color: c.accentInk, fontVariant: ['tabular-nums'] }}>{at}</Text>
            </Tappable>
          );
        })}
      </View>
    </View>
  );
}
