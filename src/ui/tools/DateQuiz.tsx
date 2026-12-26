import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';
import { LANGUAGES } from '../../reader/languages';
import type { Language } from '../../reader/api';
import { checkTyped, type Check, type Segment } from '../../tools/answer';
import type { CalendarDate, DateParts, DateSaying } from '../../tools/date';
import { acceptedForms, dateOptions, quizCalendarStart, sameDate, usualSpelling, type DateMode, type DateOption } from '../../tools/dateQuiz';
import type { Phrase } from '../../tools/phrase';
import { haptic } from '../haptics';
import { MarkCorrect } from '../MarkCorrect';
import { AnswerChoice, answerStateOf, ChoiceLine, useChoiceGap } from '../AnswerChoice';
import { Field, Text } from '../kit';
import { space, type, useTheme } from '../theme';
import { CalendarMonth, dateLabel, dateWords } from './CalendarMonth';
import { RuleLine, Status, Ways } from './ToolScreen';
import { romanLanguage } from '../../core/script';
import { RomanizationButton, RomanOnly, useRomanShown } from '../Romanization';

/**
 * Saying dates besides saying it aloud: pick the phrase, type it, or read the phrase and tap the
 * date. `useDateQuiz` holds what each one needs; the parts below draw them in the card (PracticeCard.tsx)
 * and its footer. Nothing is scheduled: a new date or a new setting starts the question over, and the
 * first answer to each question (or asking for the answer) is passed to `onResult`, which only leans
 * what comes up next (useMarks). A miss shows the rule behind the answer (`rule`, rules.ts) where
 * there's one.
 */

/** State that goes back to `initial` as soon as `key` (the question) changes, with no render in between showing the old answer. */
function useKeyedState<T>(key: string, initial: T): [T, (value: T) => void] {
  const [state, set] = useState({ key, value: initial });
  return [state.key === key ? state.value : initial, (value) => set({ key, value })];
}

/** Today, as the calendar opens on it to find a date. A calendar date's own fields, not a day key, so the local clock is right. */
export function today(): CalendarDate {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

export interface DateQuiz {
  /** Names the question, new for each date and setting. */
  question: string;
  /** The language being practiced, so what's said in it draws in its font. */
  language: Language;
  typed: string;
  setTyped: (text: string) => void;
  checked: Check | null;
  check: () => void;
  /** The typed answer was marked correct by the learner. */
  marked: boolean;
  markCorrect: (correct: boolean) => void;
  /** Try again: unchecked, still marked. */
  retry: () => void;
  options: DateOption[];
  correct: number;
  picked: number | null;
  choose: (index: number) => void;
  /** Whether the answer was asked for rather than given (Show answer). */
  revealed: boolean;
  /** Show answer, in Pick and Tap date: counts as missed. */
  reveal: () => void;
  /** Tap the date: the month in view, the day tapped. */
  view: CalendarDate;
  setView: (d: CalendarDate) => void;
  tapped: CalendarDate | null;
  tap: (d: CalendarDate) => void;
}

export function useDateQuiz({ mode, language, date, parts, saying, sayer, speak, next, onResult, onMarked }: {
  mode: DateMode;
  language: Language;
  date: CalendarDate;
  parts: DateParts;
  saying: DateSaying | undefined;
  sayer: ((d: CalendarDate, parts: DateParts) => DateSaying) | undefined;
  speak: (p: Phrase) => void;
  /** A new date. */
  next: () => void;
  /** How the question went: once per question, at its first answer, so Try again can't count it twice. Asking for the answer counts as missed. */
  onResult: (right: boolean) => void;
  /** The typed answer marked correct, or taken back: the miss `onResult` counted is undone, or counted again. */
  onMarked: (correct: boolean) => void;
}): DateQuiz {
  const question = `${mode}|${language}|${date.year}-${date.month}-${date.day}|${parts.weekday}|${parts.year}`;
  const resulted = useRef<string | null>(null);
  const result = (right: boolean) => {
    if (resulted.current === question) return;
    resulted.current = question;
    onResult(right);
  };
  const [typed, setTyped] = useKeyedState(question, '');
  const [checked, setChecked] = useKeyedState<Check | null>(question, null);
  const [picked, setPicked] = useKeyedState<number | null>(question, null);
  const [revealed, setRevealed] = useKeyedState(question, false);
  const [marked, setMarked] = useKeyedState(question, false);
  const [view, setView] = useKeyedState<CalendarDate>(question, quizCalendarStart(date, parts, today()));
  const [tapped, setTapped] = useKeyedState<CalendarDate | null>(question, null);

  const { options, correct } = useMemo(
    () => (sayer ? dateOptions(date, parts, sayer) : { options: [], correct: -1 }),
    // `parts` is a new object each render; its two flags are what matter.
    [sayer, date, parts.weekday, parts.year],
  );

  const check = () => {
    if (!saying || checked || !typed.trim()) return;
    const verdict = checkTyped(usualSpelling(typed, saying), acceptedForms(saying));
    setChecked(verdict);
    // Close counts as missed: the letters off are often an ending, which is the hard part.
    result(verdict.verdict === 'exact');
    if (verdict.verdict === 'exact') haptic.right(); else haptic.wrong();
    speak(saying.everyday);
  };
  const choose = (index: number) => {
    if (!saying || picked !== null || revealed) return;
    setPicked(index);
    result(index === correct);
    if (index === correct) haptic.right(); else haptic.wrong();
    speak(saying.everyday);
  };
  const tap = (d: CalendarDate) => {
    if (!saying || tapped || revealed) return;
    setTapped(d);
    result(sameDate(d, date));
    if (sameDate(d, date)) haptic.right(); else haptic.wrong();
    speak(saying.everyday);
  };
  const reveal = () => {
    if (!saying) return;
    setRevealed(true);
    result(false);
    setView({ ...date });
    speak(saying.everyday);
  };

  const markCorrect = (correct: boolean) => {
    if (!checked || checked.verdict === 'exact' || marked === correct) return;
    setMarked(correct);
    onMarked(correct);
  };

  return { question, language, typed, setTyped, checked, check, retry: () => setChecked(null), marked, markCorrect, options, correct, picked, choose, revealed, reveal, view, setView, tapped, tap };
}

/** The date as the question when it's shown as text: the weekday (or "Date"), the day and month, and the year when it's said. */
export function DateFront({ date, parts }: { date: CalendarDate; parts: DateParts }) {
  const c = useTheme();
  const words = dateWords(date);
  return (
    <View style={{ alignItems: 'center', gap: space.xs }}>
      <Text style={{ ...type.overline, color: c.textSecondary }}>{parts.weekday ? words.weekday : 'Date'}</Text>
      <Text maxFontSizeMultiplier={1.5} style={{ ...type.largeTitle, fontSize: 44, color: c.text, textAlign: 'center' }}>{`${words.month} ${date.day}`}</Text>
      {parts.year ? <Text style={{ ...type.title, fontWeight: '400', color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{date.year}</Text> : null}
    </View>
  );
}

/** Text with the marked stretches in color and underlined. */
function Marked({ segments, color, speech }: { segments: Segment[]; color: string; speech: string }) {
  const c = useTheme();
  return (
    <Text selectable accessibilityLanguage={speech} style={{ ...type.body, lineHeight: 30, color: c.text, textAlign: 'center' }}>
      {segments.map((s, i) => (s.marked
        ? <Text key={i} style={{ color, fontWeight: '700', textDecorationLine: 'underline' }}>{s.text}</Text>
        : <Text key={i}>{s.text}</Text>))}
    </Text>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.xs, alignItems: 'center' }}>
      <Text style={{ ...type.overline, color: c.textSecondary }}>{title}</Text>
      {children}
    </View>
  );
}

/** Type it: the field, in the card under the date. */
export function TypeField({ quiz, language, onNext }: { quiz: DateQuiz; language: Language; /** Return, once checked. */ onNext: () => void }) {
  const c = useTheme();
  const input = useRef<TextInputInstance>(null);
  const { checked } = quiz;
  // Japanese is checked in kana only (acceptedForms): kanji typed through the IME can't show the reading.
  const kana = language === 'ja';
  // Focused when the question comes up and again after Try again, so the keyboard is already there.
  useEffect(() => { if (!checked) input.current?.focus(); }, [checked, quiz.question]);
  return (
    <View style={{ gap: space.m, width: '100%' }}>
      <Field
        ref={input}
        keyboardLanguage={LANGUAGES[language].speech}
        label="Your answer"
        placeholder={kana ? 'Type the date in kana' : `Type the date in ${LANGUAGES[language].name}`}
        value={quiz.typed}
        onChangeText={quiz.setTyped}
        locked={!!checked}
        onSubmitEditing={checked ? onNext : quiz.check}
        submitBehavior="submit"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        returnKeyType="done"
        tone={!checked ? undefined : quiz.marked || checked.verdict === 'exact' ? 'good' : checked.verdict === 'close' ? 'near' : 'bad'}
      />
      {checked ? null : (
        <Text style={{ ...type.footnote, color: c.textSecondary, paddingHorizontal: space.xs }}>
          {`Spaces and punctuation don't matter. ${kana ? 'Type it in kana.' : 'Write the numbers as words.'}`}
        </Text>
      )}
    </View>
  );
}

/** Type it, once checked: what was right and what to fix, under the card's divider. */
export function TypeBack({ quiz, saying, rule, onPlay }: { quiz: DateQuiz; saying: DateSaying | undefined; rule: string | undefined; onPlay: (p: Phrase) => void }) {
  const c = useTheme();
  const romanShown = useRomanShown();
  const { checked } = quiz;
  if (!checked || !saying) return null;
  const under = [romanShown ? checked.expected.roman : undefined, checked.expected.note].filter(Boolean).join('\n');
  return (
    <View style={{ gap: space.m }}>
      <View style={{ alignItems: 'center' }}>
        {quiz.marked ? (
          <Status tone="good">Marked correct.</Status>
        ) : checked.verdict === 'exact' ? (
          <Status tone="good">Right.</Status>
        ) : checked.verdict === 'close' ? (
          <Status tone="warn">{`Close. ${checked.differing} ${checked.differing === 1 ? 'letter differs' : 'letters differ'}.`}</Status>
        ) : (
          <Status tone="bad">Not quite. The letters that differ are marked.</Status>
        )}
      </View>
      {checked.verdict !== 'exact' ? <MarkCorrect marked={quiz.marked} onMark={quiz.markCorrect} /> : null}
      {checked.verdict !== 'exact' && checked.typed.length ? (
        <Block title="Your answer"><Marked speech={LANGUAGES[quiz.language].speech} segments={checked.typed} color={c.danger} /></Block>
      ) : null}
      <View style={{ gap: space.xs }}>
        {checked.verdict === 'exact' ? <Marked speech={LANGUAGES[quiz.language].speech} segments={checked.correct} color={c.countDue} /> : (
          <Block title="Correct"><Marked speech={LANGUAGES[quiz.language].speech} segments={checked.correct} color={c.countDue} /></Block>
        )}
        {under ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{under}</Text> : null}
        {checked.expected.roman ? <RomanizationButton /> : null}
      </View>
      {checked.verdict !== 'exact' && rule ? <RuleLine rule={rule} /> : null}
      <Ways title="Also accepted" phrases={acceptedForms(saying).filter((p) => p.text !== checked.expected.text)} onPlay={onPlay} />
    </View>
  );
}

/** Pick the phrase: the right one among phrases for nearby dates, in the footer. The right one is marked once answered. */
export function PickChoices({ quiz }: { quiz: DateQuiz }) {
  const gap = useChoiceGap();
  const answered = quiz.picked !== null;
  const speech = LANGUAGES[quiz.language].speech;
  return (
    <View style={{ gap }}>
      {quiz.options.map((o, i) => (
        <AnswerChoice
          key={o.phrase.text}
          state={answerStateOf(answered, i === quiz.correct, quiz.picked === i)}
          onPress={() => quiz.choose(i)}
          label={o.phrase.text}
          lang={speech}
        >
          {answered && o.phrase.roman ? <RomanOnly><ChoiceLine lang={romanLanguage(o.phrase.roman, speech)}>{o.phrase.roman}</ChoiceLine></RomanOnly> : null}
        </AnswerChoice>
      ))}
    </View>
  );
}

/** Pick, once answered: whether it was right (a wrong pick says which date that phrase was), and the rule after a miss. */
export function PickBack({ quiz, rule }: { quiz: DateQuiz; rule: string | undefined }) {
  const wrong = quiz.picked !== null && quiz.picked !== quiz.correct ? quiz.options[quiz.picked] : undefined;
  return (
    <View style={{ gap: space.m }}>
      <View style={{ alignItems: 'center' }}>
        {wrong ? <Status tone="bad">{`Incorrect. That phrase is ${dateLabel(wrong.date)}.`}</Status> : <Status tone="good">Right.</Status>}
      </View>
      {wrong && rule ? <RuleLine rule={rule} /> : null}
      {quiz.options.some((o) => o.phrase.roman) ? <RomanizationButton /> : null}
    </View>
  );
}

/** Tap the date: the phrase, to read and hear, and the month calendar under it that is tapped to answer. */
export function TapFront({ quiz, saying, date, weekStartsOn }: { quiz: DateQuiz; saying: DateSaying | undefined; date: CalendarDate; weekStartsOn: 0 | 1 }) {
  const c = useTheme();
  if (!saying) return null;
  const answered = !!quiz.tapped || quiz.revealed;
  return (
    <View style={{ gap: space.l, width: '100%' }}>
      <View style={{ gap: space.xs, alignItems: 'center' }}>
        <Text selectable accessibilityLanguage={LANGUAGES[quiz.language].speech} style={{ ...type.cardBack, color: c.text, textAlign: 'center' }}>{saying.everyday.text}</Text>
        {answered && saying.everyday.roman ? <><RomanOnly><Text accessibilityLanguage={romanLanguage(saying.everyday.roman, LANGUAGES[quiz.language].speech)} style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{saying.everyday.roman}</Text></RomanOnly><RomanizationButton /></> : null}
      </View>
      <CalendarMonth
        date={quiz.view}
        weekStartsOn={weekStartsOn}
        selected={quiz.tapped}
        onChange={quiz.tap}
        onNavigate={quiz.setView}
        right={quiz.tapped || quiz.revealed ? date : undefined}
        wrong={quiz.tapped && !sameDate(quiz.tapped, date) ? quiz.tapped : undefined}
        locked={!!quiz.tapped || quiz.revealed}
      />
      {answered ? null : <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>Move to the right month and tap the date.</Text>}
    </View>
  );
}

/** What tapping the date came to, under the card's divider. */
export function TapBack({ quiz, date, rule }: { quiz: DateQuiz; date: CalendarDate; rule: string | undefined }) {
  const c = useTheme();
  if (quiz.tapped) {
    const right = sameDate(quiz.tapped, date);
    return (
      <View style={{ gap: space.m }}>
        <View style={{ alignItems: 'center' }}>
          {right
            ? <Status tone="good">Right.</Status>
            : <Status tone="bad">{`Incorrect. You tapped ${dateLabel(quiz.tapped)}. The phrase is ${dateLabel(date)}.`}</Status>}
        </View>
        {!right && rule ? <RuleLine rule={rule} /> : null}
      </View>
    );
  }
  if (quiz.revealed) {
    return (
      <View style={{ gap: space.m }}>
        <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{`That's ${dateLabel(date)}.`}</Text>
        {rule ? <RuleLine rule={rule} /> : null}
      </View>
    );
  }
  return null;
}
