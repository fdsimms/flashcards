import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import type { Correction, Language } from '../../reader/api';
import { broughtBack, chanceLine, getRightTitle, outcomeLine, outcomeText, timesLine, toBring, type BroughtBack } from '../../reader/corrections';
import { LANGUAGES } from '../../reader/languages';
import { missingWord } from '../../reader/missingWord';
import { loadPastConversations } from '../../reader/pastConversationsStorage';
import type { Missing, wordWent } from '../../reader/trying';
import { CorrectionLines } from '../CorrectionLines';
import { Card, Text, TextButton } from '../kit';
import { NotAMistake, useNotMistakes } from '../NotAMistake';
import { hairline, radius, space, type, useTheme } from '../theme';
import type { Api } from './SituationsTalk';

/** The corrections the next conversation brings back, and a word to say in it. */
export interface Earlier {
  /** The ones to get right, shown before it. */
  shown: readonly Correction[];
  /** Everything it's sent: those, but for any said to be no mistake, and the ones to say from memory. */
  sent: readonly Correction[];
  /** A word the learner was missing last time. Not shown before it, only in English during it. */
  missing?: Missing;
  dismissed: ReadonlySet<number>;
  mark: (correction: Correction, dismissed: boolean) => void;
}

/**
 * What the next conversation brings back: corrections (src/reader/corrections.ts) from the server and a word that was
 * missing (src/reader/missingWord.ts) from the phone, read when Situations opens, when the language changes, and again by
 * `reload` once a conversation's feedback has changed them. None while they're read or when they can't be: a conversation
 * starts without them rather than waiting.
 */
export function useEarlier(api: Api | null | undefined, language: Language): { earlier: Earlier; reload: () => void } {
  const [found, setFound] = useState<{ language: Language; list: readonly Correction[] } | null>(null);
  const [word, setWord] = useState<{ language: Language; missing?: Missing } | null>(null);
  const [loads, setLoads] = useState(0);
  const { dismissed, mark } = useNotMistakes(api, language);
  const asking = useRef(0);
  useEffect(() => {
    const mine = ++asking.current;
    setFound(null);
    setWord(null);
    if (!api) return;
    void loadPastConversations().then((past) => { if (asking.current === mine) setWord({ language, missing: missingWord(past, language, Date.now()) }); });
    api.corrections(language).then(
      (list) => { if (asking.current === mine) setFound({ language, list }); },
      () => undefined,
    );
    return () => { asking.current++; };
  }, [api, language, loads]);
  const reload = useCallback(() => setLoads((n) => n + 1), []);
  const list = found?.language === language ? found.list : undefined;
  const missing = word?.language === language ? word.missing : undefined;
  const back = useMemo(() => broughtBack(list ?? [], !!missing), [list, missing]);
  const earlier = useMemo(() => ({ shown: back.shown, sent: toBring(back, dismissed), missing, dismissed, mark: (c: Correction, on: boolean) => void mark(c, on) }), [back, missing, dismissed, mark]);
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

/** In How it went: each mistake brought back, on how many days it's been said right and when it comes back, then the word that was missing. `partway`: the conversation goes on. */
export function HowEarlierWent({ language, outcomes, word, partway }: { language: Language; outcomes: readonly BroughtBack[]; word: ReturnType<typeof wordWent>; partway: boolean }) {
  const c = useTheme();
  if (!outcomes.length && !word) return null;
  const rule = { borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m } as const;
  const said = { ...type.body, fontWeight: '600', color: c.text, flex: 1 } as const;
  const how = (right: boolean) => ({ ...type.footnote, color: right ? c.goodInk : c.textSecondary });
  const lang = LANGUAGES[language].speech;
  return (
    <Card>
      <Text accessibilityRole="header" style={{ ...type.headline, color: c.text }}>Try to say</Text>
      {outcomes.map((one, i) => {
        const { correction, went } = one;
        const { text, english } = outcomeText(one, partway);
        return (
          <View key={correction.id} style={{ gap: space.xs, ...(i ? rule : null) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              <Text accessibilityLanguage={english ? undefined : lang} style={said}>{text}</Text>
              {went.right === undefined || !went.of ? null : <DaysRight right={went.right} of={went.of} />}
            </View>
            <Text style={how(went.outcome === 'right')}>{outcomeLine(one, partway)}</Text>
          </View>
        );
      })}
      {word ? (
        <View style={{ gap: space.xs, ...(outcomes.length ? rule : null) }}>
          <Text style={said}>
            {word.word ? <Text accessibilityLanguage={lang}>{word.word}</Text> : word.english}
            {word.word ? <Text style={{ ...type.subhead, fontWeight: '400', color: c.textSecondary }}>{`  ${word.english}`}</Text> : null}
          </Text>
          <Text style={how(word.right)}>{word.line}</Text>
        </View>
      ) : null}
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
