import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import type { Correction, Language } from '../../reader/api';
import { broughtBack, chanceLine, getRightTitle, outcomeLine, timesLine, toBring, type BroughtBack } from '../../reader/corrections';
import { LANGUAGES } from '../../reader/languages';
import { CorrectionLines } from '../CorrectionLines';
import { Card, Text, TextButton } from '../kit';
import { NotAMistake, useNotMistakes } from '../NotAMistake';
import { hairline, radius, space, type, useTheme } from '../theme';
import type { Api } from './SituationsTalk';

const NONE = broughtBack([]);

/** The corrections the next conversation brings back. */
export interface Earlier {
  /** The ones to get right, shown before it. */
  shown: readonly Correction[];
  /** Everything it's sent: those, but for any said to be no mistake, and the ones to say from memory. */
  sent: readonly Correction[];
  dismissed: ReadonlySet<number>;
  mark: (correction: Correction, dismissed: boolean) => void;
}

/**
 * The corrections the next conversation brings back (src/reader/corrections.ts), read when Situations opens,
 * when the language changes, and again by `reload` once a conversation's feedback has changed them. None while
 * they're read or when they can't be: a conversation starts without them rather than waiting.
 */
export function useEarlier(api: Api | null | undefined, language: Language): { earlier: Earlier; reload: () => void } {
  const [found, setFound] = useState<{ language: Language; back: ReturnType<typeof broughtBack> } | null>(null);
  const [loads, setLoads] = useState(0);
  const { dismissed, mark } = useNotMistakes(api, language);
  const asking = useRef(0);
  useEffect(() => {
    const mine = ++asking.current;
    setFound(null);
    if (!api) return;
    api.corrections(language).then(
      (list) => { if (asking.current === mine) setFound({ language, back: broughtBack(list) }); },
      () => undefined,
    );
    return () => { asking.current++; };
  }, [api, language, loads]);
  const reload = useCallback(() => setLoads((n) => n + 1), []);
  const back = found?.language === language ? found.back : NONE;
  const earlier = useMemo(() => ({ shown: back.shown, sent: toBring(back, dismissed), dismissed, mark: (c: Correction, on: boolean) => void mark(c, on) }), [back, dismissed, mark]);
  return { earlier, reload };
}

/** What was said wrong over the same line said right, why, and how often, with Not a mistake under it. `play`: a button to hear it. */
export function EarlierMistake({ language, correction, earlier, play }: { language: Language; correction: Correction; earlier: Earlier; play?: React.ReactNode }) {
  const c = useTheme();
  const { id, written, corrected, note } = correction;
  const dismissed = earlier.dismissed.has(id);
  const times = timesLine(correction);
  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View style={{ flex: 1, gap: space.xs }}>
          {/* No mistake: the line as it was said, with nothing struck out. */}
          <CorrectionLines language={language} written={written} corrected={dismissed ? written : corrected} note={dismissed ? undefined : note} />
          {times && !dismissed ? <Text style={{ ...type.footnote, fontWeight: '600', color: c.text }}>{times}</Text> : null}
        </View>
        {dismissed ? null : play}
      </View>
      {/* An older server can't take one back. */}
      {correction.right === undefined ? null : <NotAMistake dismissed={dismissed} onChange={(on) => earlier.mark(correction, on)} />}
    </View>
  );
}

/** How many of the ones shown are still to get right. */
export const leftToGet = ({ shown, dismissed }: Earlier): number => shown.filter((e) => !dismissed.has(e.id)).length;

/** Above Start: the mistakes to get right this time, and that there'll be a chance to. Nothing when there's none. */
export function FromLastTime({ language, earlier }: { language: Language; earlier: Earlier }) {
  const c = useTheme();
  const router = useRouter();
  const { shown } = earlier;
  const left = leftToGet(earlier);
  if (!shown.length) return null;
  return (
    <Card style={{ alignSelf: 'stretch' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <Text accessibilityRole="header" style={{ ...type.headline, color: c.text, flex: 1 }}>{getRightTitle(left)}</Text>
        <TextButton label="All mistakes" onPress={() => router.push({ pathname: '/journal-mistakes', params: { language } })} />
      </View>
      {shown.map((e, i) => (
        <View key={e.id} style={i ? { borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m } : undefined}>
          <EarlierMistake language={language} correction={e} earlier={earlier} />
        </View>
      ))}
      {left ? <Text style={{ ...type.footnote, color: c.textSecondary, borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m }}>{chanceLine(left)}</Text> : null}
    </Card>
  );
}

/** In How it went: each mistake brought back, on how many days it's been said right, and when it comes back. */
export function HowEarlierWent({ language, outcomes }: { language: Language; outcomes: readonly BroughtBack[] }) {
  const c = useTheme();
  if (!outcomes.length) return null;
  return (
    <Card>
      <Text accessibilityRole="header" style={{ ...type.headline, color: c.text }}>Mistakes from before</Text>
      {outcomes.map((one, i) => {
        const { correction, went } = one;
        return (
          <View key={correction.id} style={{ gap: space.xs, ...(i ? { borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m } : null) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.body, fontWeight: '600', color: c.text, flex: 1 }}>{correction.corrected}</Text>
              {went.right === undefined || !went.of ? null : <DaysRight right={went.right} of={went.of} />}
            </View>
            <Text style={{ ...type.footnote, color: went.outcome === 'right' ? c.goodInk : c.textSecondary }}>{outcomeLine(one)}</Text>
          </View>
        );
      })}
    </Card>
  );
}

/** A dot for each day it has to be said right, filled for each it has been. */
function DaysRight({ right, of }: { right: number; of: number }) {
  const c = useTheme();
  return (
    <View accessible accessibilityLabel={`Right on ${right} of ${of} days`} style={{ flexDirection: 'row', gap: 5 }}>
      {Array.from({ length: of }, (_, i) => (
        <View key={i} style={{ width: 11, height: 11, borderRadius: radius.pill, borderWidth: 1.5, borderColor: i < right ? c.goodInk : c.textTertiary, backgroundColor: i < right ? c.goodInk : 'transparent' }} />
      ))}
    </View>
  );
}
