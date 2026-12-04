import React from 'react';
import { View, type TextStyle } from 'react-native';
import { Text } from './kit';
import { pitchShape } from '../core/accentDictionary';
import { morae } from '../core/pitchAccent';
import { space, type, useTheme } from './theme';

/** The width of the line over the high morae and of the tick down at the drop. */
const LINE = 1.5;

/**
 * A Japanese reading drawn with its pitch accent (the accent dictionary, accentDictionary.ts): a line over
 * the morae said high and a tick down after the mora the pitch drops from, at the end for a drop onto the
 * particle after the word (はし, bridge). A reading with several accents shows each, joined by "or". Its
 * text (はしꜜ) is what VoiceOver reads. A reading that isn't all kana is shown as written.
 */
export function PitchReading({ pitch, label, style }: { pitch: { reading: string; accents: number[] }; label: string; style?: TextStyle }) {
  const c = useTheme();
  const split = morae(pitch.reading);
  const text: TextStyle = { ...type.body, lineHeight: 24, color: c.textSecondary, ...style };
  if (!split.length) return <Text style={{ ...text, textAlign: 'center' }}>{label}</Text>;
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'flex-end', columnGap: space.s, rowGap: space.xs }}>
      {pitch.accents.map((accent, n) => {
        const { high, dropAfter } = pitchShape(split.length, accent);
        return (
          <React.Fragment key={accent}>
            {n > 0 ? <Text style={text}>or</Text> : null}
            <View style={{ flexDirection: 'row', paddingTop: space.xs }}>
              {split.map((mora, k) => (
                <View
                  key={k}
                  style={{
                    borderTopWidth: LINE, borderTopColor: high[k] ? c.textSecondary : 'transparent',
                    borderRightWidth: LINE, borderRightColor: dropAfter === k ? c.textSecondary : 'transparent',
                  }}
                >
                  <Text style={text}>{mora}</Text>
                </View>
              ))}
            </View>
          </React.Fragment>
        );
      })}
    </View>
  );
}
