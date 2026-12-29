import React, { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { failureText } from '../../core/failure';
import { checkAnswer } from '../../core/forms';
import { FIXED_NOTE, nudgeFor, settle } from '../../core/secondTry';
import { RetryNote, useSecondTry } from '../useSecondTry';
import { grammarPoint, noteWithExample } from '../../core/grammar';
import { DRILL_QUESTIONS, drillPrompts, missingNote, type DrillPrompt, type GrammarAnswer } from '../../core/grammarDrills';
import { MarkCorrect } from '../MarkCorrect';
import type { Repo } from '../../db/repo';
import { ApiError, type Api } from '../../reader/api';
import { sendGrammarAnswers } from '../reader/useGrammarRotation';
import { LANGUAGES } from '../../reader/languages';
import { useChoiceGap } from '../AnswerChoice';
import { ChoiceButton, type ChoiceState } from '../FormsDrill';
import { ghostWords, nothing } from '../../core/ghost';
import { Block } from '../Ghost';
import { haptic } from '../haptics';
import { EmptyState, ErrorNote, Field, Help, Screen, Text, TextButton } from '../kit';
import { hairline, radius, space, type, usePaper, useTheme, readable } from '../theme';
import { useHeaderInset } from '../useHeaderInset';
import { keyboardPadding } from '../useKeyboardInset';
import { useReservedKeyboard } from '../useReservedKeyboard';
import { TranslationRow } from '../TranslationRow';
import { TapSentence } from '../TapSentence';
import { useGlossAhead } from '../useSentenceGloss';
import { useRecordedVoice } from '../useRecordedVoice';
import { Status } from './ToolScreen';
import { useAnswerModeToolbar, type AnswerMode } from '../AnswerModeMenu';
import type { CardMotion } from '../SwipeCard';
import { CardSkeleton, PickSkeleton, SAMPLE_CHOICES } from './CardSkeleton';
import { FootButton, PickFooter, PracticeCard } from './PracticeCard';
import { RoundProgress } from '../RoundProgress';
import { RoundResults } from './RoundResults';

interface Answered {
  prompt: DrillPrompt;
  given: string;
  right: boolean;
  /** The answer as logged, so marking it correct (or taking that back) changes that row. */
  logged: GrammarAnswer;
  /** The learner marked this typed answer correct. */
  marked?: boolean;
  /** Typed with only an accent or a mark off: shown, but counted wrong, since that can be another form. */
  almost: boolean;
  picked: boolean;
  /** Spelled right on the second try: still a miss. */
  fixed?: boolean;
}

/**
 * One grammar drill (docs/grammar.md, step 5): the server's questions on `points`, one at a time,
 * picked or typed, each answer written to the phone as it's given (`addGrammarAnswer`), then how
 * it went. Nothing here touches a card.
 */
/** The language a prompt's sentence is read in. */
const promptLanguage = (p: DrillPrompt) => grammarPoint(p.pointId)?.language ?? 'es';
const promptSpeech = (p: DrillPrompt) => LANGUAGES[promptLanguage(p)].speech;
const wholeSentence = (p: DrillPrompt) => p.before + p.middle + p.after;

export function GrammarDrill({ api, repo, points, count = DRILL_QUESTIONS, onDone }: { api: Api; repo: Repo; points: string[]; /** Questions in the round. */ count?: number; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const c = usePaper();
  const choiceGap = useChoiceGap();
  // The card isn't in a ScrollView, so nothing else moves it below the header.
  const header = useHeaderInset();
  const [prompts, setPrompts] = useState<DrillPrompt[] | null>(null);
  const [note, setNote] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [answered, setAnswered] = useState<Answered[]>([]);
  const [typed, setTyped] = useState('');
  const retry = useSecondTry();
  // One answer box serves every typed prompt, so the keyboard stays up from one to the next; focused again if a tap had put it away.
  const input = useRef<TextInputInstance>(null);
  useEffect(() => { input.current?.focus(); }, [index]);
  const [mode, setMode] = useState<AnswerMode>('pick');
  // One id for the drill: its answers count together when the next drill is worked out.
  const drillId = useRef(`${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
  // Set while an answer is being written: a second tap must not answer the same question twice.
  const busy = useRef(false);
  // The question last answered: busy clears before the answer is drawn, so a tap in between mustn't
  // log this question again (FormsDrill guards the same way).
  const answeredIndex = useRef(-1);
  const voice = useRecordedVoice(repo);
  // The question whose translation was tapped open; any other question starts with it hidden.
  const [translated, setTranslated] = useState(-1);
  useEffect(() => () => { voice.stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const load = async () => {
    setError(null);
    try {
      const [set, saved] = await Promise.all([api.drills(points, count), repo.formsAnswerMode()]);
      setMode(saved);
      setNote(missingNote(set.missing, set.writing));
      setPrompts(drillPrompts(set.questions));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : failureText(e, { what: "Couldn't load the drill.", next: 'Try again.' }));
    }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A finished round's answers go to Read & Listen's server, which moves a practiced point on once
  // it's learned (src/reader/rotation.ts); one left partway goes when the shelf next opens.
  const finished = !!prompts && prompts.length > 0 && index >= prompts.length;
  useEffect(() => { if (finished) void sendGrammarAnswers(api, repo); }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pick or Type, in the header's menu, above the early returns as every hook must be. A question that
  // can only be picked dims Type without changing the saved choice.
  const live = prompts && index < prompts.length ? prompts[index] : undefined;
  const switchMode = (m: AnswerMode) => { setMode(m); repo.saveFormsAnswerMode(m); };
  const toolbar = useAnswerModeToolbar(!prompts && !error ? 'loading' : live ? { mode: mode === 'pick' || !live.typable ? 'pick' : 'type', typeOff: !live.typable, onChange: switchMode } : null);
  const motion = useRef<CardMotion | null>(null);
  // The keyboard's height pads the whole screen, so the field, Check and Next in the footer stay above it.
  const typing = !!live && !(mode === 'pick' || !live.typable) && answered.length <= index;
  const keyboard = useReservedKeyboard(typing ? String(index) : '', live ? promptSpeech(live) : undefined, false);

  const asking = prompts?.[index];
  useGlossAhead(asking ? promptLanguage(asking) : undefined, asking ? wholeSentence(asking) : '', asking?.english ?? '');
  // The whole sentence is heard after every answer, so it's recorded while it's asked.
  useEffect(() => { if (asking) voice.prepare(wholeSentence(asking), promptSpeech(asking)); }, [asking]); // eslint-disable-line react-hooks/exhaustive-deps
  const title = points.length === 1 ? grammarPoint(points[0])?.name ?? 'Grammar' : 'Grammar';
  if (error) {
    return (
      <Screen title={title} largeTitle={false} footer={<FootButton label="Done" onPress={onDone} />}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>
          <ErrorNote message={error} onRetry={load} />
        </ScrollView>
      </Screen>
    );
  }
  if (!prompts) {
    return (
      <View style={{ flex: 1 }}>
      <Screen
        title={title}
        largeTitle={false}
        toolbar={toolbar}
        footer={(
          <PickSkeleton giveUp="I don't know">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: choiceGap }}>
              {SAMPLE_CHOICES.map((choice, i) => <ChoiceButton key={i} label={choice} state="open" onPress={nothing} />)}
            </View>
          </PickSkeleton>
        )}
      >
        <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
          <CardSkeleton total={count}>
            <View style={{ alignItems: 'center', gap: space.s }}>
              <PointPill label={ghostWords(16)} />
              <Text style={{ ...type.title, fontWeight: '600', textAlign: 'center' }}>{ghostWords(38)}</Text>
              <TextButton label="Show translation" onPress={nothing} />
            </View>
          </CardSkeleton>
        </View>
      </Screen>
      </View>
    );
  }

  if (!prompts.length) {
    return (
      <Screen title={title} largeTitle={false} footer={<FootButton label="Done" onPress={onDone} />}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: space.m }}>
          <EmptyState icon="questionmark.bubble" title="No questions yet" body={note} />
        </ScrollView>
      </Screen>
    );
  }

  const prompt = prompts[index];
  const current = answered.length > index ? answered[index] : undefined;

  if (index >= prompts.length) {
    const right = answered.filter((a) => a.right).length;
    const byPoint = [...new Set(answered.map((a) => a.prompt.pointId))].map((id) => {
      const mine = answered.filter((a) => a.prompt.pointId === id);
      return { id, label: grammarPoint(id)?.name ?? id, right: mine.filter((a) => a.right).length, asked: mine.length };
    });
    return (
      <Screen title={title} largeTitle={false} footer={<FootButton label="Done" onPress={onDone} />}>
        <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
          <RoundResults title="Grammar points" what="right" right={right} asked={answered.length} parts={byPoint} note={note} />
        </View>
      </Screen>
    );
  }

  const picking = mode === 'pick' || !prompt.typable;

  // The whole sentence with its answer in, so it isn't read before the question is answered.
  const say = (p: DrillPrompt) => voice.say(wholeSentence(p), promptSpeech(p), { word: true });
  const answer = async (sent: string, picked: boolean, show = false) => {
    if (current || busy.current || answeredIndex.current === index) return;
    busy.current = true;
    try {
      const found = picked ? (sent === prompt.answer ? 'right' : 'wrong') : checkAnswer(sent, [prompt.answer]);
      if (!picked && !show && retry.hold(sent, nudgeFor(sent, found, [prompt.answer], prompt.choices.filter((choice) => choice !== prompt.answer), promptSpeech(prompt)))) return;
      const { given, verdict, fixed } = picked ? { given: sent, verdict: found, fixed: undefined } : settle(retry.tried, sent, found);
      const right = verdict === 'right';
      const logged: GrammarAnswer = { pointId: prompt.pointId, drillId: drillId.current, kind: prompt.kind, correct: right, answeredAt: new Date().toISOString() };
      await repo.addGrammarAnswer(logged);
      if (right) haptic.right(); else haptic.wrong();
      setAnswered((a) => [...a, { prompt, given, right, logged, almost: verdict === 'almost', fixed, picked }]);
      answeredIndex.current = index;
      say(prompt);
    } catch (e) {
      Alert.alert("Couldn't save this answer", failureText(e, { next: 'The question is still here: answer it again.' }));
    } finally {
      busy.current = false;
    }
  };
  /** A typed answer marked correct, or taken back: its logged row and the round's count follow. */
  const markCorrect = async (correct: boolean) => {
    if (!current || current.picked || current.right !== !!current.marked || busy.current) return;
    busy.current = true;
    try {
      await repo.markGrammarAnswer(current.logged, correct);
      setAnswered((a) => a.map((x, i) => (i === index ? { ...x, right: correct, marked: correct } : x)));
    } catch (e) {
      Alert.alert(correct ? "Couldn't mark it correct" : "Couldn't undo that", failureText(e, { next: 'Try again.' }));
    } finally {
      busy.current = false;
    }
  };
  const next = () => { retry.clear(); setTyped(''); setIndex((i) => i + 1); };
  const state = (choice: string): ChoiceState => (!current ? 'open' : choice === prompt.answer ? 'right' : choice === current.given ? 'wrongPick' : 'other');
  const point = grammarPoint(prompt.pointId);

  const field = (
    <Field
      ref={input}
      label="Your answer"
      value={current && !current.fixed ? current.given : typed}
      onChangeText={setTyped}
      locked={!!current}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      autoFocus
      returnKeyType="done"
      keyboardLanguage={promptSpeech(prompt)}
      onSubmitEditing={() => { if (current) next(); else if (typed.trim()) answer(typed, false); }}
      submitBehavior="submit"
      tone={!current ? undefined : current.right ? 'good' : current.fixed ? 'near' : 'bad'}
      warn={!current && !!retry.tried}
      marking={!current && retry.tried?.nudge === 'mark'}
    />
  );
  const footer = (
    <PickFooter
      answered={!!current}
      next={index === prompts.length - 1 ? 'See how you did' : 'Next'}
      onNext={next}
      giveUp={{ label: "I don't know", onPress: () => answer('', true) }}
      check={picking ? undefined : keyboard > 0 ? null : <FootButton label="Check" onPress={() => answer(typed, false)} disabled={!typed.trim() || typed.trim() === retry.tried?.given} />}
    >
      {picking ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: choiceGap }}>
          {prompt.choices.map((choice) => (
            <ChoiceButton key={choice} speech={promptSpeech(prompt)} label={choice} state={state(choice)} onPress={() => answer(choice, true)} />
          ))}
        </View>
      ) : (
        <>
          {field}
          {!current && retry.tried ? <RetryNote tried={retry.tried} language={promptSpeech(prompt)} onShow={() => answer(retry.tried!.given, false, true)} /> : null}
        </>
      )}
    </PickFooter>
  );

  return (
    <View style={{ flex: 1, paddingBottom: picking ? 0 : keyboardPadding(keyboard, insets.bottom) }}>
    <Screen title={title} largeTitle={false} toolbar={toolbar} footer={footer}>
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
      <PracticeCard
        questionKey={String(index)}
        cardKey={`${index}|${current ? 'answered' : 'open'}`}
        swipe={false}
        motion={motion}
        onMark={() => {}}
        waiting={prompts.length - index - 1}
        progress={<RoundProgress results={prompts.map((_, i) => answered[i]?.right)} total={prompts.length} at={index} />}
        onPlay={current ? () => say(prompt) : undefined}
        speech={promptSpeech(prompt)}
        front={(
          <View style={{ width: '100%' }}>
            <View style={{ alignItems: 'center', gap: space.s }}>
              {prompt.label ? <PointPill label={prompt.label} /> : null}
              {current ? (
                <TapSentence language={promptLanguage(prompt)} english={prompt.english} style={{ ...type.title, fontWeight: '600', color: c.text }} markStyle={{ color: prompt.kind === 'gap' ? c.accent : c.text, textDecorationLine: 'underline', textDecorationColor: c.accent }} center segments={[{ text: prompt.before, marked: false }, { text: prompt.middle, marked: true }, { text: prompt.after, marked: false }]}>
                  <Text accessibilityLanguage={promptSpeech(prompt)} style={{ ...type.title, fontWeight: '600', color: c.text, textAlign: 'center' }}>
                    {prompt.before}
                    <Text style={{ color: prompt.kind === 'gap' ? c.accent : c.text, textDecorationLine: 'underline', textDecorationColor: c.accent }}>{prompt.middle}</Text>
                    {prompt.after}
                  </Text>
                </TapSentence>
              ) : (
                <Text
                  // Until it's answered, VoiceOver reads the gap as "blank" rather than the underscores.
                  accessibilityLanguage={promptSpeech(prompt)}
                  accessibilityLabel={prompt.kind === 'which' ? undefined : `${prompt.before.trimEnd()} blank ${prompt.after.trimStart()}`.trim()}
                  style={{ ...type.title, fontWeight: '600', color: c.text, textAlign: 'center' }}
                >
                  {prompt.before}
                  {prompt.kind === 'which' ? (
                    <Text style={{ color: c.text, textDecorationLine: 'underline', textDecorationColor: c.accent }}>{prompt.middle}</Text>
                  ) : (
                    <Text style={{ color: c.accent }}>_____</Text>
                  )}
                  {prompt.after}
                </Text>
              )}
              {current || translated === index ? (
                <TranslationRow centered>
                  <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{prompt.english}</Text>
                </TranslationRow>
              ) : (
                <TextButton label="Show translation" onPress={() => setTranslated(index)} />
              )}
              {prompt.source ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{prompt.source}</Text> : null}
            </View>
          </View>
        )}
        back={current ? (
          <View style={{ gap: space.s }}>
            {current.fixed && !current.marked ? <Help>{FIXED_NOTE}</Help> : null}
            <View style={{ alignItems: 'center' }}>
              {current.marked
                ? <Status tone="good">{`Marked correct: ${prompt.answer}`}</Status>
                : current.right
                  ? <Status tone="good">Right.</Status>
                  : current.fixed
                  ? <Status tone="warn">{`Right on the second try: ${prompt.answer}`}</Status>
                  : <Status tone="bad">{`${current.almost ? 'Almost' : 'Not quite'}. It's ${prompt.answer}.`}</Status>}
            </View>
            {current.picked || (current.right && !current.marked) ? null : <MarkCorrect marked={!!current.marked} onMark={markCorrect} />}
            {current.almost && !current.marked ? <Help>Only an accent or a mark differs, but here that changes the form, so it's marked wrong.</Help> : null}
            {point ? (
              <View style={{ borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.s, marginTop: space.xs }}>
                <Text style={{ ...type.footnote, color: c.textSecondary }}>
                  <Text style={{ fontWeight: '600', color: c.text }}>{`${point.name}.`}</Text>
                  {` ${noteWithExample(point)}.`}
                </Text>
              </View>
            ) : null}
          </View>
        ) : undefined}
      />
      </View>
    </Screen>
    </View>
  );
}

/** Over the sentence: the grammar point a gap is about, with its hint. */
function PointPill({ label }: { label: string }) {
  const c = useTheme();
  return (
    <Block style={{ paddingHorizontal: space.m, paddingVertical: space.xs, borderRadius: radius.pill, backgroundColor: c.fill }}>
      <Text style={{ ...type.subhead, color: c.textSecondary }}>{label}</Text>
    </Block>
  );
}
