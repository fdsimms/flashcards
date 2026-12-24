import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { Api, InputTime } from '../../reader/api';
import { inputRowLabel, inputRows } from '../../reader/inputTime';
import { SectionTitle, Text } from '../kit';
import { Reveal } from '../motion';
import { hairline, space, type, useTheme } from '../theme';

/**
 * This week, at the foot of the Read tab: how long each language was read and listened to over the last 7 days
 * (reader/inputTime.ts), one bar a language split into reading and listening (podcasts and videos played are
 * listening), with when a language
 * that had none was last read. It reports only and sets no goal. Asked each time the home comes
 * into view; a server that can't be reached, or an older one with no such route, shows nothing,
 * and so does a learner with one language, who has nothing to compare.
 */
export function ReadInputTime({ api }: { api: Api }) {
  const c = useTheme();
  const [time, setTime] = useState<InputTime | null>(null);

  useFocusEffect(useCallback(() => {
    let live = true;
    api.inputTime().then((t) => { if (live) setTime(t); }, () => { if (live) setTime(null); });
    return () => { live = false; };
  }, [api]));

  const rows = time ? inputRows(time, new Date()) : [];
  if (!time || rows.length < 2) return null;
  return (
    <Reveal>
      <View style={{ gap: space.s }}>
        <View>
          <SectionTitle>This week</SectionTitle>
          <Text style={{ ...type.footnote, color: c.textSecondary }}>{`Time reading and listening, last ${time.days} days`}</Text>
        </View>
        {rows.map((row, i) => (
          <View key={row.language} accessible accessibilityLabel={inputRowLabel(row, time.languages[i])} style={{ gap: space.s, paddingVertical: space.s, borderTopWidth: i === 0 ? 0 : hairline, borderTopColor: c.border }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}>
              <Text style={{ ...type.headline, color: c.text, flexShrink: 1 }}>{row.name}</Text>
              <Text style={{ ...type.headline, color: c.text, fontVariant: ['tabular-nums'] }}>{row.total}</Text>
            </View>
            {row.reading || row.listening ? (
              // The two parts are set apart by a gap as well as by color, for anyone who can't tell the colors apart.
              <View style={{ flexDirection: 'row', gap: 2, height: 10 }}>
                {row.reading ? <View style={{ width: `${row.reading * 100}%`, backgroundColor: c.chart, ...(row.listening ? null : END) }} /> : null}
                {row.listening ? <View style={{ width: `${row.listening * 100}%`, flexShrink: 1, backgroundColor: c.chartSecond, ...END }} /> : null}
              </View>
            ) : null}
            {row.note ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{row.note}</Text> : null}
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: space.l }}>
          {([['Reading', c.chart], ['Listening', c.chartSecond]] as const).map(([label, color]) => (
            <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 }}>
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
              <Text style={{ ...type.footnote, color: c.textSecondary }}>{label}</Text>
            </View>
          ))}
        </View>
      </View>
    </Reveal>
  );
}

/** The rounded end of a bar. */
const END = { borderTopRightRadius: 4, borderBottomRightRadius: 4 } as const;
