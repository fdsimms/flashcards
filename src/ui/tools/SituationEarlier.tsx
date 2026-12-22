import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { Correction, EarlierOutcome, Language } from '../../reader/api';
import { BRING_BACK, chanceLine, outcomeLine } from '../../reader/corrections';
import { LANGUAGES } from '../../reader/languages';
import { CorrectionLines } from '../CorrectionLines';
import { Card, Icon, Text, TextButton } from '../kit';
import { hairline, space, type, useTheme } from '../theme';
import type { Api } from './SituationsTalk';

const NONE: Correction[] = [];

/**
 * The corrections the next conversation brings back (src/reader/corrections.ts), read when Situations opens,
 * when the language changes, and again by `reload` once a conversation's feedback has changed them. None while
 * they're read or when they can't be: a conversation starts without them rather than waiting.
 */
export function useEarlier(api: Api | null | undefined, language: Language): { earlier: Correction[]; reload: () => void } {
  const [found, setFound] = useState<{ language: Language; list: Correction[] } | null>(null);
  const [loads, setLoads] = useState(0);
  const asking = useRef(0);
  useEffect(() => {
    const mine = ++asking.current;
    setFound(null);
    if (!api) return;
    api.corrections(language).then(
      (list) => { if (asking.current === mine) setFound({ language, list: list.slice(0, BRING_BACK) }); },
      () => undefined,
    );
    return () => { asking.current++; };
  }, [api, language, loads]);
  const reload = useCallback(() => setLoads((n) => n + 1), []);
  return { earlier: found?.language === language ? found.list : NONE, reload };
}

/** Above Start: what was corrected last time, and that Claude gives a chance to say it right. Nothing when there's none. */
export function FromLastTime({ language, earlier }: { language: Language; earlier: readonly Correction[] }) {
  const c = useTheme();
  const router = useRouter();
  if (!earlier.length) return null;
  return (
    <Card style={{ alignSelf: 'stretch' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <Text accessibilityRole="header" style={{ ...type.headline, color: c.text, flex: 1 }}>From last time</Text>
        <TextButton label="All mistakes" onPress={() => router.push({ pathname: '/journal-mistakes', params: { language } })} />
      </View>
      {earlier.map((e, i) => (
        <View key={e.id} style={i ? { borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m } : undefined}>
          <CorrectionLines language={language} written={e.written} corrected={e.corrected} note={e.note} />
        </View>
      ))}
      <Text style={{ ...type.footnote, color: c.textSecondary, borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m }}>{chanceLine(earlier.length)}</Text>
    </Card>
  );
}

/** In How it went: each correction brought back, and whether it was said right this time. */
export function HowEarlierWent({ language, outcomes }: { language: Language; outcomes: readonly { correction: Correction; outcome: EarlierOutcome['outcome'] }[] }) {
  const c = useTheme();
  if (!outcomes.length) return null;
  return (
    <Card>
      <Text accessibilityRole="header" style={{ ...type.headline, color: c.text }}>From last time</Text>
      {outcomes.map(({ correction, outcome }, i) => (
        <View key={correction.id} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.m, ...(i ? { borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m } : null) }}>
          <View style={{ paddingTop: space.xs }}>
            <Icon name={outcome === 'right' ? 'checkmark' : 'arrow.counterclockwise'} size={18} color={outcome === 'right' ? c.goodInk : c.textSecondary} weight="semibold" />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.body, fontWeight: '600', color: c.text }}>{correction.corrected}</Text>
            <Text style={{ ...type.footnote, color: outcome === 'right' ? c.goodInk : c.textSecondary }}>{outcomeLine(outcome)}</Text>
          </View>
        </View>
      ))}
    </Card>
  );
}
