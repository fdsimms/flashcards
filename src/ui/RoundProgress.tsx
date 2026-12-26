import React from 'react';
import { View } from 'react-native';
import { radius, useTheme } from './theme';

/** Past this many questions a segment gets too thin to read, so the strip is one bar instead. */
export const MOST_SEGMENTS = 20;

/**
 * How far a practice round has got, the same in every drill, at the top of the question: one
 * segment per question, green once answered right the first time, red once missed, the question on
 * screen outlined in the accent (filled with it on the card table), and the rest the quiet fill. A round
 * of more than `MOST_SEGMENTS` is one bar with the same colors in order and no outline. VoiceOver reads it as one line ("5 of
 * 10, 3 right so far").
 *
 * `results[i]` is question i's first answer (true right, false missed), undefined until it's
 * answered; `at` is the question on screen, left out once the round is over.
 */
export function RoundProgress({ results, total, at }: { results: readonly (boolean | undefined)[]; total: number; at?: number }) {
  const c = useTheme();
  const right = results.filter((r) => r === true).length;
  const answered = results.filter((r) => r !== undefined).length;
  const place = at !== undefined && at < total ? at + 1 : answered;
  // On the card table the current question is filled, so missed is the deeper red: the pale `danger` reads as the gold beside it.
  // Right is the ink, which stays apart from that red by lightness too.
  const good = c.cards ? c.goodInk : c.good;
  const color = (i: number) => (results[i] === true ? good : results[i] === false ? c.again : c.cards && i === at ? c.button : c.fill);
  const label = `${place} of ${total}, ${right} right so far`;
  if (total > MOST_SEGMENTS) {
    return (
      <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={{ flexDirection: 'row', height: 6, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: c.fill }}>
        {Array.from({ length: total }, (_, i) => <View key={i} style={{ flex: 1, backgroundColor: color(i) }} />)}
      </View>
    );
  }
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 4 }}>
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={{
            flex: 1, height: 6, borderRadius: radius.pill, backgroundColor: color(i),
            // The same width whether or not it's the one on screen, so nothing shifts as the round moves on.
            borderWidth: 1.5, borderColor: i === at && results[i] === undefined ? c.accent : 'transparent',
          }}
        />
      ))}
    </View>
  );
}
