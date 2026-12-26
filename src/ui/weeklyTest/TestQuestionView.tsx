import React, { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { answeredRight, type TestQuestion } from '../../tools/weeklyTest';
import { AnswerChoice, answerStateOf } from '../AnswerChoice';
import { AspectChip } from '../AspectChip';
import { ghostWords, nothing } from '../../core/ghost';
import { Ghost, Real } from '../Ghost';
import { haptic } from '../haptics';
import { Button, Field, Icon, Meter, Screen, Tag, Text, TextButton } from '../kit';
import { FOOTER_BUTTON_HEIGHT } from '../ReviewFooter';
import { SwipeCard, type CardMotion } from '../SwipeCard';
import { radius, readable, smooth, space, type, useTheme } from '../theme';
import { FootButton } from '../tools/PracticeCard';
import { useSoundWait, type PlaySound } from '../useSoundingButton';
import { useHeaderInset } from '../useHeaderInset';
import { keyboardPadding, useKeyboardInset } from '../useKeyboardInset';

/**
 * A weekly test's question on the top card of what's left of it: picked from its choices or typed, then the answer shown
 * with why. Its English is shown from the start, except for a sentence to type as heard. One screen for the whole test,
 * its answer kept by `questionKey`, so the header and the card stay put from one question to the next.
 * `onAnswer` is told once, when it's answered; `onNext` moves on. `onOpenPoint`, where given, opens the grammar point
 * a missed question was about.
 */
export function TestQuestionScreen({ title, q, questionKey, at, total, language, note, onAnswer, onNext, onPlay, onOpenPoint }: {
  title: string;
  q: TestQuestion;
  /** Names the question in this sitting: the same one asked in the next sitting starts unanswered. */
  questionKey: string;
  /** Which question this is, from 0, of `total`. */
  at: number;
  total: number;
  language: Language;
  /** Under the progress line (that this sitting isn't the one kept). */
  note?: string;
  onAnswer: (given: string, right: boolean) => void;
  onNext: () => void;
  onPlay?: (text: string) => ReturnType<PlaySound>;
  onOpenPoint?: (id: string) => void;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  // The keyboard's height pads the whole screen, so the answer box and Check stay above it.
  const keyboard = useKeyboardInset(undefined, false);
  // The card isn't in a ScrollView of the screen's, so nothing else moves it below the header.
  const header = useHeaderInset();
  const motion = useRef<CardMotion | null>(null);
  const [entry, setEntry] = useState<{ key: string; typed: string; given?: string }>({ key: '', typed: '' });
  const { typed, given } = entry.key === questionKey ? entry : { typed: '', given: undefined };
  const answered = given !== undefined;
  // Set as the answer is given: a second tap before the first is drawn mustn't answer twice.
  const told = useRef('');

  const answer = (value: string) => {
    if (answered || told.current === questionKey || !value.trim()) return;
    told.current = questionKey;
    const ok = answeredRight(q, value);
    if (ok) haptic.right(); else haptic.wrong();
    setEntry({ key: questionKey, typed: value, given: value });
    onAnswer(value, ok);
  };

  return (
    <View style={{ flex: 1, paddingBottom: q.choices || answered ? 0 : keyboardPadding(keyboard, insets.bottom) }}>
    <Screen
      title={title}
      largeTitle={false}
      footer={answered
        ? <FootButton label={at === total - 1 ? 'See results' : 'Next'} onPress={onNext} />
        // Next's room is kept while a question is picked, so the choices don't jump up under the finger when it appears.
        : q.choices ? <View style={{ minHeight: FOOTER_BUTTON_HEIGHT }} />
          : <FootButton label="Check" disabled={!typed.trim()} onPress={() => answer(typed)} />}
    >
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
        <View style={{ ...readable, paddingHorizontal: space.xl, paddingTop: space.s, gap: space.xs }}>
          <View accessible accessibilityRole="progressbar" accessibilityLabel={`Question ${at + 1} of ${total}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Text style={{ ...type.subhead, fontWeight: '600', color: c.text, fontVariant: ['tabular-nums'] }}>{`${at + 1} of ${total}`}</Text>
            <Meter value={at / total} color={c.accent} track={c.cards?.back} style={{ flex: 1 }} />
          </View>
          {note ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{note}</Text> : null}
        </View>
        <SwipeCard enabled={false} waiting={total - at - 1} top={space.m} cardKey={questionKey} shown={[]} motion={motion} onRate={async () => {}}>
          <ScrollView key={questionKey} keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...readable, flexGrow: 1, padding: space.xl, gap: space.l }}>
            <Question
              q={q}
              language={language}
              typed={typed}
              given={given}
              onType={(text) => setEntry({ key: questionKey, typed: text })}
              onAnswer={answer}
              onPlay={onPlay}
              onOpenPoint={onOpenPoint}
            />
          </ScrollView>
        </SwipeCard>
      </View>
    </Screen>
    </View>
  );
}

/**
 * A weekly test's screen until its first question is drawn. `total` is how many it asks, once that's known, and `waiting`
 * says what it's doing, in the room Next takes later.
 */
export function TestQuestionSkeleton({ title, language, total, waiting }: { title: string; language: Language; total?: number; waiting?: string }) {
  const c = useTheme();
  const header = useHeaderInset();
  const motion = useRef<CardMotion | null>(null);
  const sample: TestQuestion = {
    key: 'loading', kind: 'fits', topic: { key: 'loading', label: '' }, ask: ghostWords(16), before: ghostWords(14), after: ` ${ghostWords(16)}`,
    english: ghostWords(38), choices: [7, 9, 6].map((n) => ghostWords(n)), answer: '',
  };
  return (
    <View style={{ flex: 1 }}>
    <Screen
      title={title}
      largeTitle={false}
      footer={(
        <View style={{ minHeight: FOOTER_BUTTON_HEIGHT, justifyContent: 'center' }}>
          {waiting ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{waiting}</Text> : null}
        </View>
      )}
    >
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
        <Ghost style={{ flex: 1 }}>
          <View style={{ ...readable, paddingHorizontal: space.xl, paddingTop: space.s, flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            {total ? <Real><Text style={{ ...type.subhead, fontWeight: '600', color: c.text, fontVariant: ['tabular-nums'] }}>{`1 of ${total}`}</Text></Real>
              : <Text style={{ ...type.subhead, fontWeight: '600', fontVariant: ['tabular-nums'] }}>1 of 10</Text>}
            <Meter value={0} color={c.accent} track={c.cards?.back} style={{ flex: 1 }} />
          </View>
          <SwipeCard enabled={false} waiting={(total ?? 10) - 1} top={space.m} cardKey="loading" shown={[]} motion={motion} onRate={async () => {}}>
            <ScrollView contentContainerStyle={{ ...readable, flexGrow: 1, padding: space.xl, gap: space.l }}>
              <Question q={sample} language={language} typed="" given={undefined} onType={nothing} onAnswer={nothing} />
            </ScrollView>
          </SwipeCard>
        </Ghost>
      </View>
    </Screen>
    </View>
  );
}

/** Says the sentence to type again, with a spinner while its recording is fetched. */
function PlayAgain({ onPlay }: { onPlay: PlaySound }) {
  const sound = useSoundWait();
  const play = () => {
    const started = onPlay();
    if (started) sound.wait(started);
  };
  return <Button label="Play it again" variant="secondary" icon="speaker.wave.2" busy={sound.loading} onPress={play} />;
}

/** What's on the card: the question at the top, then its choices or answer box at the foot with what came of it over them. */
function Question({ q, language, typed, given, onType, onAnswer, onPlay, onOpenPoint }: {
  q: TestQuestion;
  language: Language;
  typed: string;
  /** The answer given; none until then. */
  given: string | undefined;
  onType: (text: string) => void;
  onAnswer: (value: string) => void;
  onPlay?: (text: string) => ReturnType<PlaySound>;
  onOpenPoint?: (id: string) => void;
}) {
  const c = useTheme();
  const answered = given !== undefined;
  const right = answered && answeredRight(q, given);
  const gap = q.before !== undefined || q.after !== undefined;
  // Under the sentence from the start, since it says which word is asked for (a Thai sentence often reads right with
  // more than one). A sentence to type as heard shows it only once answered.
  const translation = q.english && (answered || !q.speak) ? <Text selectable style={{ ...type.body, color: c.textSecondary }}>{q.english}</Text> : null;
  const point = q.topic.key.startsWith('grammar:') ? q.topic.key.slice('grammar:'.length) : undefined;

  return (
    <>
      <View style={{ flexGrow: 1, gap: space.m }}>
        <Text style={{ ...type.headline, color: c.textSecondary }}>{q.ask}</Text>
        {q.title ? <Text style={{ ...type.headline, color: c.text }}>{q.title}</Text> : null}
        {q.context?.length ? (
          <View style={{ gap: space.xs }}>
            {q.context.map((line, i) => <Text key={i} style={{ ...type.body, color: c.textSecondary }}>{line}</Text>)}
          </View>
        ) : null}
        {gap ? (
          <Text
            // Until it's answered, VoiceOver reads the gap as "blank" rather than the underscores.
            accessibilityLabel={answered ? undefined : `${(q.before ?? '').trimEnd()} blank ${(q.after ?? '').trimStart()}`.trim()}
            style={{ ...type.heroLong, color: c.text }}
          >
            {q.before}
            {answered ? <Text style={{ color: c.goodInk }}>{q.answer}</Text> : '______'}
            {q.after}
          </Text>
        ) : null}
        {q.lines?.map((line, i) => <Text key={i} style={{ ...(i === 0 ? type.heroLong : type.body), color: i === 0 ? c.text : c.textSecondary }}>{line}</Text>)}
        {q.cue || q.aspect ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
            {q.cue ? <Tag text={q.cue} color={c.violetInk} fill={c.violetFill} icon="text.book.closed" /> : null}
            {q.aspect ? <AspectChip aspect={q.aspect} /> : null}
          </View>
        ) : null}
        {q.speak && onPlay ? <PlayAgain onPlay={() => onPlay(q.speak!)} /> : null}
        {translation}
      </View>

      {answered ? (
        <View style={{ gap: space.s }}>
          <View accessibilityLiveRegion="polite" style={{ gap: space.xs, backgroundColor: c.fill, borderRadius: radius.l, ...smooth, padding: space.l }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <Icon name={right ? 'checkmark.circle.fill' : 'xmark.circle.fill'} size={18} color={right ? c.goodInk : c.danger} />
              <Text style={{ ...type.headline, color: right ? c.goodInk : c.danger }}>{right ? 'Right' : 'Not quite'}</Text>
            </View>
            {right || q.choices ? null : <Text style={{ ...type.body, color: c.text }}>{`Answer: ${q.answer}`}</Text>}
            {q.reason ? (
              <Text selectable style={{ ...type.body, color: c.text }}>
                {q.kind === 'fits' ? <Text style={{ fontWeight: '600' }}>{`Why ${q.answer}: `}</Text> : null}
                {q.reason}
              </Text>
            ) : null}
          </View>
          {!right && point && onOpenPoint ? (
            <TextButton label={`Open ${q.topic.label}`} onPress={() => onOpenPoint(point)} style={{ alignSelf: 'flex-start' }} />
          ) : null}
        </View>
      ) : null}

      {q.choices ? (
        <View style={{ gap: space.s }}>
          {q.choices.map((choice) => (
            <AnswerChoice key={choice} solid state={answerStateOf(answered, choice === q.answer, choice === given)} label={choice} onPress={() => onAnswer(choice)} />
          ))}
        </View>
      ) : (
        <Field
          compact
          label="Your answer"
          value={answered ? given : typed}
          onChangeText={onType}
          locked={answered}
          tone={!answered ? undefined : right ? 'good' : 'bad'}
          keyboardLanguage={LANGUAGES[language].speech}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={() => onAnswer(typed)}
          placeholder={q.forms ? 'The form' : 'The sentence'}
        />
      )}
    </>
  );
}
