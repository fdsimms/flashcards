import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View, useColorScheme } from 'react-native';
import { failureText } from '../core/failure';
import { compareTyped } from '../core/typedCompare';
import type { Api, Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { PART_QUESTIONS, saidRight, type SayQuestion } from '../tools/unitCheck';
import { AspectChip } from './AspectChip';
import { haptic } from './haptics';
import { Button, ErrorNote, Help, ProgressBar, Text, TextInput } from './kit';
import { Reveal } from './motion';
import { hairline, MIN_TAP, radius, readable, smooth, space, type, useTheme } from './theme';
import { TapSentence } from './TapSentence';
import { useGlossAhead } from './useSentenceGloss';
import { TypedDiff } from './TypedDiff';
import { ListeningNote, SpeakButton } from './SpeakButton';
import { useSpokenAnswer } from './useSpokenAnswer';

/** A sentence of the Say part missed: what was said and the sentence. */
export interface SayMiss { said: string; right: string; english: string }

/**
 * The Say part of a unit check (src/tools/unitCheck.ts): each English sentence said aloud (or typed), checked as
 * Sentences checks it. The same words count as right; anything else can be checked by Claude for other wording,
 * whose "right" counts too. Nothing here rates a card.
 */
export function UnitCheckSay({ api, language, questions, onDone }: {
  /** Read & Listen, for Claude's check of other wording; null without it. */
  api: Api | null;
  language: Language;
  questions: SayQuestion[];
  onDone: (right: number, missed: SayMiss[]) => void;
}) {
  const c = useTheme();
  const dark = useColorScheme() === 'dark';
  const name = LANGUAGES[language].name;
  const speech = LANGUAGES[language].speech;
  const [at, setAt] = useState(0);
  const [typed, setTyped] = useState('');
  const [said, setSaid] = useState(false);
  // Marked once Check is tapped: right by the words, or by Claude's check.
  const [marked, setMarked] = useState<boolean | null>(null);
  const [byClaude, setByClaude] = useState(false);
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [results, setResults] = useState<{ right: boolean; said: string }[]>([]);
  const q = questions[at];
  const spoken = useSpokenAnswer(speech, { expected: q?.text, onHeard: (heard) => { setTyped(heard); setSaid(true); } });
  useEffect(() => { spoken.cancel(); setTyped(''); setSaid(false); setMarked(null); setByClaude(false); setProblem(null); }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  const comparison = useMemo(() => (q ? compareTyped(q.text, typed) : null), [q, typed]);
  useGlossAhead(language, q?.text ?? '', q?.english ?? '');
  if (!q) return null;

  const check = () => {
    spoken.cancel();
    const right = saidRight(q, typed);
    if (right) haptic.right(); else haptic.wrong();
    setMarked(right);
  };
  // Claude's check of other wording (Sentences' Check mine): its "right" counts as right.
  const checkMine = async () => {
    if (!api || checking) return;
    setChecking(true);
    setProblem(null);
    try {
      const result = await api.checkWriting({ kind: 'translate', language, attempt: typed.trim(), english: q.english, reference: q.text });
      setByClaude(true);
      if (result.verdict === 'right') { haptic.success(); setMarked(true); }
    } catch (e) {
      setProblem(failureText(e, { what: "Couldn't check your sentence.", next: 'Try again.' }));
    } finally {
      setChecking(false);
    }
  };
  const next = () => {
    const all = [...results, { right: !!marked, said: typed.trim() }];
    if (at + 1 >= questions.length) {
      onDone(all.filter((r) => r.right).length, all.flatMap((r, i) => (r.right ? [] : [{ said: r.said, right: questions[i].text, english: questions[i].english }])));
      return;
    }
    setResults(all);
    setAt(at + 1);
  };

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.l, gap: space.m }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ ...type.footnote, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{`Sentence ${at + 1} of ${questions.length}`}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>Speaking</Text>
      </View>
      <ProgressBar value={at / Math.max(questions.length, PART_QUESTIONS)} label="Progress through this part" />
      <Reveal key={q.key} rise={10} style={{ gap: space.l, alignItems: 'center', paddingTop: space.m }}>
        <View style={{ gap: space.s, alignItems: 'center' }}>
          <Text style={{ ...type.overline, color: c.textSecondary }}>{`Say it in ${name}`}</Text>
          <Text selectable style={{ ...type.cardBack, color: c.text, textAlign: 'center' }}>{q.english}</Text>
          {q.aspect ? <AspectChip aspect={q.aspect} /> : null}
        </View>
        {marked === null ? (
          <View style={{ gap: space.xl, alignItems: 'center', alignSelf: 'stretch' }}>
            <SpeakButton spoken={spoken} size="hero" />
            <ListeningNote spoken={spoken} language={name} />
            <TextInput
              keyboardLanguage={speech}
              value={typed}
              onChangeText={(t) => { setTyped(t); setSaid(false); }}
              multiline
              autoCorrect={false}
              spellCheck={false}
              placeholder="Type it"
              accessibilityLabel={`Your sentence, in ${name}`}
              placeholderTextColor={c.textTertiary}
              selectionColor={c.accent}
              keyboardAppearance={dark ? 'dark' : 'light'}
              style={{
                ...type.reading, color: c.text, backgroundColor: c.surface, ...smooth, borderRadius: radius.m, alignSelf: 'stretch',
                borderWidth: hairline, borderColor: c.border, paddingHorizontal: space.m, paddingVertical: space.s, minHeight: MIN_TAP,
              }}
            />
          </View>
        ) : (
          <View style={{ gap: space.m, alignSelf: 'stretch' }}>
            {typed.trim() && comparison ? (
              <TypedDiff comparison={comparison} showExpected size="body" lang={speech} expectedLabel="Right" typedLabel={said ? 'You said' : 'Yours'} tap={{ language, english: q.english }} />
            ) : (
              <TapSentence language={language} english={q.english} style={{ ...type.reading, fontWeight: '600', color: c.text }} center segments={[{ text: q.text, marked: false }]}>
                <Text selectable accessibilityLanguage={speech} style={{ ...type.reading, fontWeight: '600', color: c.text, textAlign: 'center' }}>{q.text}</Text>
              </TapSentence>
            )}
            <Text style={{ ...type.headline, color: marked ? c.goodInk : c.warningInk, textAlign: 'center' }}>{marked ? 'Right' : 'Not this time'}</Text>
            {!marked && api && typed.trim() && !byClaude ? (
              <View style={{ gap: space.xs, alignItems: 'center' }}>
                <Button variant="secondary" label="Check mine" busy={checking} onPress={checkMine} />
                <Help>Yours can be right in other words. Claude checks it.</Help>
              </View>
            ) : null}
            {!marked && byClaude ? <Help>{"Claude didn't find it right either."}</Help> : null}
            {problem ? <ErrorNote message={problem} onRetry={checkMine} /> : null}
          </View>
        )}
      </Reveal>
      {marked === null
        ? <Button label="Check" disabled={!typed.trim()} onPress={check} />
        : <Button label={at + 1 >= questions.length ? 'Done' : 'Next'} onPress={next} />}
    </ScrollView>
  );
}
