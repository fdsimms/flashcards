import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import type { Language } from '../../reader/api';
import { SHORT_WINDOW } from '../../reader/picture/fit';
import { beforeHello, seenAgain, startSaid, thereAgain, type Regular } from '../../reader/picture/regulars';
import { loadRegulars } from '../../reader/regularsStorage';
import { Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { BarView } from './BarView';

const MOODS = { stranger: 'listening', friend: 'listening' } as const;

/**
 * Who is at the bar again (src/reader/picture/regulars.ts): undefined until they've been read, and null for nobody, or once
 * `meetNew` was asked for, until the start screen is left (`open`).
 */
export function useThereAgain(open: boolean, language: Language, dayStartsAtHour: number): { again: Regular | null | undefined; meetNew: () => void } {
  const [all, setAll] = useState<Regular[]>();
  const [someoneNew, setSomeoneNew] = useState(false);
  useFocusEffect(useCallback(() => {
    let live = true;
    void loadRegulars().then((r) => { if (live) setAll(r); });
    return () => { live = false; };
  }, []));
  useEffect(() => { if (!open) setSomeoneNew(false); }, [open]);
  const meetNew = useCallback(() => setSomeoneNew(true), []);
  return { again: someoneNew ? null : all && (thereAgain(all, language, new Date(), dayStartsAtHour) ?? null), meetNew };
}

/**
 * The start screen when somebody the learner has met is there, which says so (the owner's choice, 1 January 2027, over saying
 * nothing and leaving them to be recognized): who it is to look at, with nothing else of them given away, and what will happen.
 */
export function RegularStart({ regular, now, dayStartsAtHour }: { regular?: Regular; now: Date; dayStartsAtHour: number }) {
  const c = useTheme();
  const short = useWindowDimensions().height < SHORT_WINDOW;
  if (!regular) return null;
  return (
    <View style={{ gap: space.m, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: short ? 190 : 340, paddingBottom: short ? 0 : space.s }}>
        <BarView meeting={regular.who} now={beforeHello(regular)} moods={MOODS} label={seenAgain(regular)} style={{ borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.m, ...smooth }} />
      </View>
      <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text, textAlign: 'center' }}>You two have met</Text>
      {startSaid(regular, now, dayStartsAtHour).map((line) => <Text key={line} style={{ ...type.body, color: c.textSecondary, textAlign: 'center', maxWidth: 340 }}>{line}</Text>)}
    </View>
  );
}
