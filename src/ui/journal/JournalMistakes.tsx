import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { failureText } from '../../core/failure';
import type { Api, JournalKind, Language } from '../../reader/api';
import { kindDrill, kindPractice, mistakeWhere, timesText } from '../../reader/journal';
import { CASE_LANGUAGES } from '../../tools/cases';
import { useApp } from '../AppContext';
import { CorrectionLines } from '../CorrectionLines';
import { Ghost } from '../Ghost';
import { sampleKinds } from './JournalSkeletons';
import { ErrorNote, Help, Screen, Segments, Text, TextButton } from '../kit';
import { NotAMistake, useNotMistakes } from '../NotAMistake';
import { SheetScroll } from '../SheetScroll';
import { hairline, space, type, usePaper } from '../theme';
import { useDayStartsAt } from '../useDayStartsAt';

const CASE_LANGUAGE_LIST = Object.keys(CASE_LANGUAGES) as Language[];

/**
 * What you keep getting wrong (src/reader/journal.ts): each kind of mistake Claude's first checks found in the
 * journal, Situations, Sentences, One-minute talk and Replying cards, the most frequent first, with its latest example, where it was made and its
 * practice. A case ending offers Which case, where it already counts as a miss; a grammar point offers its drill
 * if it has one, its page and Use it in texts, which sets it to Practice for Read & Listen and Sentences. That last
 * one is only for a point with no grammar card, since a card decides how texts use its point. Nothing here grades a card.
 */
export function JournalMistakes({ api, language }: { api: Api; language: Language }) {
  const c = usePaper();
  const router = useRouter();
  const [days, setDays] = useState<60 | 0>(60);
  const [kinds, setKinds] = useState<JournalKind[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [practicing, setPracticing] = useState<Record<string, 'busy' | 'done' | string>>({});
  const asking = useRef(0);
  const hour = useDayStartsAt(useApp().repo);
  const { dismissed, mark } = useNotMistakes(api, language);

  const load = useCallback(async () => {
    const mine = ++asking.current;
    setError(null);
    setKinds(null);
    try {
      const got = await api.journal(language, days);
      if (asking.current === mine) setKinds(got.kinds);
    } catch (e) {
      if (asking.current === mine) setError(failureText(e, { what: "Couldn't read your mistakes.", next: 'Try again.' }));
    }
  }, [api, language, days]);
  useEffect(() => { void load(); }, [load]);

  const useInTexts = async (point: string) => {
    setPracticing((p) => ({ ...p, [point]: 'busy' }));
    try {
      await api.setGrammar(point, 'practice');
      setPracticing((p) => ({ ...p, [point]: 'done' }));
    } catch (e) {
      setPracticing((p) => ({ ...p, [point]: failureText(e, { what: "Couldn't set it to Practice.", next: 'Try again.' }) }));
    }
  };

  const rows = (kinds ?? sampleKinds(language, 4)).map((k, i) => {
    // Its latest example can be said to be no mistake, which leaves the others of its kind. It stays here, for Undo, until the page is read again.
    const id = k.correction ?? undefined;
    const taken = id !== undefined && dismissed.has(id);
    const count = k.count - (taken ? 1 : 0);
    const practice = count ? kindPractice(k, CASE_LANGUAGE_LIST, language) : null;
    const state = k.point ? practicing[k.point] : undefined;
    const drill = kindDrill(k);
    return (
      <View key={k.group} style={{ gap: space.s, borderTopWidth: i ? hairline : 0, borderTopColor: c.border, paddingTop: i ? space.l : 0 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.m }}>
          <Text accessibilityRole="header" style={{ ...type.headline, color: c.text, flex: 1 }}>{k.name}</Text>
          {count ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{timesText(count)}</Text> : null}
        </View>
        {/* An older server says neither where nor when. */}
        {k.source ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{mistakeWhere(k, hour)}</Text> : null}
        {k.written && k.corrected !== k.written ? <CorrectionLines language={language} written={k.written} corrected={taken ? k.written : k.corrected} note={taken ? undefined : k.note} /> : null}
        {id === undefined ? null : <NotAMistake dismissed={taken} onChange={(on) => void mark({ id, case: k.group.startsWith('case:') ? k.group.slice(5) : undefined }, on)} />}
        {practice === 'cases' ? (
          <>
            <Help>Counted as a miss in Which case, so this case comes up more there and in Today's plan.</Help>
            <View style={{ flexDirection: 'row' }}>
              <TextButton label="Practice in Which case" onPress={() => router.push({ pathname: '/tool', params: { id: 'cases', language } })} />
            </View>
          </>
        ) : practice === 'point' && k.point ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {drill ? <TextButton label="Practice this in Grammar" onPress={() => router.push({ pathname: '/tool', params: { id: 'grammar', points: JSON.stringify([drill]) } })} /> : null}
              <TextButton label="Read about it" onPress={() => router.push({ pathname: '/read-grammar-point', params: { id: k.point! } })} />
              {k.has_card ? null : <TextButton label={state === 'done' ? 'Used in texts' : 'Use it in texts'} busy={state === 'busy'} disabled={state === 'done'} onPress={() => void useInTexts(k.point!)} />}
            </View>
            {state && state !== 'busy' && state !== 'done' ? <ErrorNote message={state} /> : null}
          </>
        ) : null}
      </View>
    );
  });

  return (
    <Screen title="Mistakes" largeTitle={false}>
      <SheetScroll>
        <Segments options={[{ value: 60, label: '60 days' }, { value: 0, label: 'All time' }]} value={days} onChange={setDays} />
        {error ? <ErrorNote message={error} onRetry={() => load()} /> : !kinds ? <Ghost style={{ gap: space.l }}>{rows}</Ghost> : !kinds.length ? (
          <Help>{days ? 'No mistakes in the last 60 days. What Claude corrects in your journal, Situations, Sentences, One-minute talk and Replying cards shows here.' : 'No mistakes yet. What Claude corrects in your journal, Situations, Sentences, One-minute talk and Replying cards shows here.'}</Help>
        ) : rows}
        {kinds?.length ? <Help>{"From your journal, Situations, Sentences, One-minute talk and Replying cards. The one you miss most is offered as the week's focus when it has a drill."}</Help> : null}
      </SheetScroll>
    </Screen>
  );
}
