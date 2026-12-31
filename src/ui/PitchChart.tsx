import React, { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { pitchPath, pitchRange, type PitchLine } from '../core/pitch';
import { placeWords, type PitchWord } from '../core/pitchWords';
import { Text } from './kit';
import { space, type, useTheme } from './theme';
import { toneColor } from './toneColor';

const WIDTH = 300;
const HEIGHT = 120;

export const NO_PITCH = { what: "Couldn't hear a pitch in your take.", next: 'Record it again a little louder, or closer to the phone.' };

/**
 * A take's pitch drawn over a recording's (src/core/pitch.ts), each around its own speaker's middle pitch, with a key.
 * `words` are a line's words, each under the part of the recording that says it (src/core/pitchWords.ts). `caption` goes
 * beside the key. A guide to listen with: nothing here says whether a tone was right.
 */
export function PitchChart({ recording, yours, unread, caption, spoken, words }: {
  recording: PitchLine | null;
  yours: PitchLine;
  /** There is a recording, and its pitch couldn't be read. */
  unread?: boolean;
  caption?: string | null;
  /** What VoiceOver adds to "Pitch line". */
  spoken?: string | null;
  words?: readonly PitchWord[];
}) {
  const c = useTheme();
  const range = pitchRange(recording, yours);
  const grid = [HEIGHT / 4, HEIGHT / 2, (HEIGHT * 3) / 4];
  return (
    <View style={{ gap: space.s }} accessible accessibilityLabel={`Pitch line: your pitch${recording || unread ? " drawn over the recording's" : ''}${spoken ? `. ${spoken}` : ''}.`}>
      <View style={{ height: HEIGHT }}>
        <Svg width="100%" height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none">
          {grid.map((y) => <Line key={y} x1={0} x2={WIDTH} y1={y} y2={y} stroke={c.border} strokeWidth={1} />)}
          {recording ? <Path d={pitchPath(recording, WIDTH, HEIGHT, range)} fill="none" stroke={c.accent} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" /> : null}
          <Path d={pitchPath(yours, WIDTH, HEIGHT, range)} fill="none" stroke={c.countNew} strokeWidth={3} strokeDasharray="7 5" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
        <Text style={{ ...type.caption, color: c.textTertiary, position: 'absolute', top: 0, left: space.xs }}>higher</Text>
        <Text style={{ ...type.caption, color: c.textTertiary, position: 'absolute', bottom: 0, left: space.xs }}>lower</Text>
      </View>
      {words?.length ? <WordsUnder words={words} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.m }}>
        {recording ? <Key color={c.accent} label="Recording" /> : unread ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{"The recording's pitch couldn't be read."}</Text> : null}
        <Key color={c.countNew} label="Yours" dashed />
        {caption ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{caption}</Text> : null}
      </View>
    </View>
  );
}

/** The words, each measured first, then put where `placeWords` finds room for it. Nothing shows where there isn't any. */
function WordsUnder({ words }: { words: readonly PitchWord[] }) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const [total, setTotal] = useState(0);
  // By the words and the text size, so sizes measured for others aren't used.
  const of = `${fontScale} ${words.map((w) => w.spans.map((s) => s.text).join('')).join(' ')}`;
  const [measured, setMeasured] = useState<{ of: string; sizes: Record<number, { width: number; height: number }> }>({ of, sizes: {} });
  const sizes = measured.of === of ? measured.sizes : {};
  const known = total > 0 && words.every((_, i) => sizes[i]);
  const placed = known ? placeWords(words.map((w, i) => ({ width: sizes[i]!.width, at: w.at })), total) : null;
  const row = Math.max(0, ...Object.values(sizes).map((s) => s.height));
  if (known && !placed) return null;
  const rows = placed ? Math.max(...placed.map((p) => p.row)) + 1 : 1;
  return (
    <View onLayout={(e) => setTotal(e.nativeEvent.layout.width)} style={{ height: rows * row, minHeight: type.callout.lineHeight, opacity: placed ? 1 : 0 }}>
      {words.map((w, i) => {
        const at = placed?.[i];
        return (
          <Text
            key={`${of} ${i}`}
            numberOfLines={1}
            onLayout={at ? undefined : (e) => {
              const { width, height } = e.nativeEvent.layout;
              setMeasured((m) => ({ of, sizes: { ...(m.of === of ? m.sizes : {}), [i]: { width: Math.ceil(width) + 1, height } } }));
            }}
            style={{ ...type.callout, color: c.text, position: 'absolute', left: at?.left ?? 0, top: (at?.row ?? 0) * row, width: at ? sizes[i]!.width : undefined, textAlign: 'center' }}
          >
            {w.spans.map((s, k) => (s.tone ? <Text key={k} style={{ color: toneColor(c, s.tone) }}>{s.text}</Text> : s.text))}
          </Text>
        );
      })}
    </View>
  );
}

function Key({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 }}>
      <View style={{ width: 18, borderTopWidth: 3, borderColor: color, borderStyle: dashed ? 'dashed' : 'solid' }} />
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{label}</Text>
    </View>
  );
}
