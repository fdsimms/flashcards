import React from 'react';
import { View } from 'react-native';
import { morePlaces, otherPlaces, placeJoiner, type HeardWord } from '../../reader/heardWords';
import { readAgo } from '../../reader/relisten';
import { videoLength } from '../../reader/video';
import { Tappable, Text } from '../kit';
import { hairline, space, type, useTheme } from '../theme';

/**
 * Heard in the wild's lines in a word's popup in Watch (docs/read-and-listen/architecture.md, "Heard
 * in the wild"): that it's new in the deck and when it was started, and the other places it comes up,
 * each a tap away.
 */
export function HeardWordNote({ word, line, video, times, dayStartsAtHour, onJump }: {
  word: HeardWord;
  /** The line of the word tapped. */
  line: number;
  video: boolean;
  times: readonly (readonly number[])[];
  dayStartsAtHour: number;
  onJump: (line: number) => void;
}) {
  const c = useTheme();
  const ago = word.startedAt ? readAgo(word.startedAt, new Date(), dayStartsAtHour) : '';
  const places = otherPlaces(word, line);
  const note = { ...type.footnote, color: c.textSecondary };
  return (
    <View style={{ marginTop: space.xs, paddingTop: space.s, borderTopWidth: hairline, borderTopColor: c.border, gap: space.xs }}>
      <Text style={note}>{ago ? `New in your deck. You started it ${ago}.` : 'New in your deck.'}</Text>
      {places.lines.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' }}>
          <Text style={note}>{`Also in this ${video ? 'video' : 'episode'} at `}</Text>
          {places.lines.map((l, i) => {
            const at = videoLength((times[l]?.[0] ?? 0) / 1000);
            return (
              <React.Fragment key={l}>
                {i > 0 ? <Text style={note}>{placeJoiner(i, places.lines.length, places.more)}</Text> : null}
                <Tappable onPress={() => onJump(l)} accessibilityRole="button" accessibilityLabel={`Play from ${at}`}>
                  <Text style={{ ...type.footnote, fontWeight: '600', color: c.accent, fontVariant: ['tabular-nums'] }}>{at}</Text>
                </Tappable>
              </React.Fragment>
            );
          })}
          {places.more ? <Text style={note}>{morePlaces(places.more)}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}
