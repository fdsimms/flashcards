import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { studyWeekStart, weekKey } from '../../core/week';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import {
  TEST_QUESTIONS, isTestOpen, lockedText, previousResult, questionsFor, resultFor, resultOf, shownText, type TestAnswer, type TestQuestion, type TestResult,
} from '../../tools/weeklyTest';
import { recordTestResult, useWeeklyTests } from '../../tools/weeklyTestStorage';
import { useApp } from '../AppContext';
import { Button, Help, Loading, Meter, Screen, Text } from '../kit';
import { useQuiet } from '../quietPrefs';
import { readable, space, type, useTheme } from '../theme';
import { useCoursesIn } from '../useCourses';
import { useCollection } from '../useCrams';
import { usePhoneSpeech } from '../usePhoneSpeech';
import { useStudyDay } from '../useStudyDay';
import { useLanguageDecks, useWeeklyTestsDue } from '../useWeeklyTestsDue';
import { TestQuestionView } from './TestQuestionView';
import { useWeeklyTestQuestions } from './useWeeklyTestQuestions';
import { WeeklyTestResults } from './WeeklyTestResults';

/** A sitting: the first counts (`practice` false) unless the week's test was taken already; `only` is a sitting of the questions missed. */
type Sitting = { n: number; practice: boolean; only?: TestQuestion[] };

/**
 * A weekly test in one language (src/tools/weeklyTest.ts): its questions one at a time, each answer shown, then the
 * results. Locked until the day's reviews in the language are done. The first try of the week is kept; a retake and
 * practicing what was missed are not. Nothing here rates or schedules a card.
 */
export function WeeklyTest({ language }: { language: Language }) {
  const c = useTheme();
  const router = useRouter();
  const { repo, reader } = useApp();
  const name = LANGUAGES[language].name;
  const hour = reader.dayStartsAtHour;
  const day = useStudyDay(hour);
  const thisWeek = useMemo(() => weekKey(studyWeekStart(new Date(), hour)), [hour, day]); // eslint-disable-line react-hooks/exhaustive-deps -- a new study day can start a new week
  const tests = useWeeklyTests();
  const collection = useCollection(repo);
  const courses = useCoursesIn(collection);
  const due = useWeeklyTestsDue(courses)?.tests.find((t) => t.language === language);
  const deck = useLanguageDecks().find((l) => l.language === language)?.deck;
  const quiet = useQuiet().active;
  const speech = usePhoneSpeech(repo);

  const [sitting, setSitting] = useState<Sitting>({ n: 1, practice: false });
  // Drawn for a sitting that's open: the week's first, once it's unlocked (`due` is taken after that), or a practice one.
  const asking = isTestOpen({ practice: sitting.practice, drawn: false, state: due?.state });
  const count = asking ? due?.questions ?? TEST_QUESTIONS[tests?.prefs.length ?? 'short'] : 0;
  const answered = tests ? questionsFor(tests.prefs, language) : 'listen';
  const listening = !!tests && answered === 'listen' && !quiet;
  const typing = answered !== 'pick';
  const drawn = useWeeklyTestQuestions({ collection, language, deck, week: thisWeek, count, listening, typing, sitting: sitting.n });
  const questions = sitting.only ?? drawn.questions;
  // The week the questions were drawn in, so a test taken across the rollover counts for it.
  const week = drawn.week ?? thisWeek;
  const kept = tests ? resultFor(tests.results, language, week) : undefined;
  const practice = sitting.practice || !!kept;
  const open = isTestOpen({ practice: sitting.practice, drawn: !!drawn.questions, state: due?.state });

  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<TestAnswer[]>([]);
  const [result, setResult] = useState<{ result: TestResult; practice: boolean; questions: TestQuestion[] }>();
  const q = questions?.[at];

  // A sentence to hear plays as its question shows.
  useEffect(() => {
    if (q?.speak && !result) void speech.sayLine(q.speak, LANGUAGES[language].speech, false);
  }, [q?.key, result]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (next: Omit<Sitting, 'n'>) => {
    setSitting((s) => ({ ...next, n: s.n + 1 }));
    setAt(0);
    setAnswers([]);
    setResult(undefined);
  };

  const finish = (all: TestAnswer[]) => {
    const done = resultOf(language, week, all, Date.now());
    setResult({ result: done, practice, questions: questions ?? [] });
    if (!practice) void recordTestResult(done);
  };

  const body = (() => {
    if (!tests || !collection.loaded) return <Loading />;
    if (result) {
      const missed = result.questions.filter((x) => answers.some((a) => a.key === x.key && !a.right));
      return (
        <WeeklyTestResults
          result={result.result}
          previous={previousResult(tests.results, language, week)}
          practice={result.practice}
          language={language}
          deck={deck}
          notes={collection.notes}
          cards={collection.cards}
          onPracticeMissed={() => start({ practice: true, only: missed })}
          onRetake={() => start({ practice: true })}
        />
      );
    }
    if (kept && !sitting.practice) {
      // Taken already this week: its results, and practice from there.
      return (
        <WeeklyTestResults
          result={kept}
          previous={previousResult(tests.results, language, week)}
          practice={false}
          language={language}
          deck={deck}
          notes={collection.notes}
          cards={collection.cards}
          onRetake={() => start({ practice: true })}
        />
      );
    }
    if (!open && !due) return <Help>{`There's no ${name} test this week. Turn it on in Settings, Weekly test.`}</Help>;
    if (!open) return <Help>{`${lockedText(name)}.`}</Help>;
    if (!questions) {
      return (
        <View style={{ gap: space.m }}>
          <Loading />
          <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{drawn.waiting}</Text>
        </View>
      );
    }
    if (!questions.length) {
      return <Help>{`Nothing to test yet. A test asks about your ${name} skill cards once you've studied some.`}</Help>;
    }
    if (!q) return <Loading />;
    return (
      <View style={{ gap: space.l }}>
        <View style={{ gap: space.xs }}>
          <Text style={{ ...type.footnote, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{`${at + 1} of ${questions.length}`}</Text>
          <Meter value={at / questions.length} color={c.accent} />
        </View>
        <TestQuestionView
          key={`${sitting.n}:${q.key}`}
          q={q}
          language={language}
          last={at === questions.length - 1}
          onPlay={(text) => void speech.sayLine(text, LANGUAGES[language].speech, false)}
          onOpenPoint={reader.api ? (id) => router.push({ pathname: '/read-grammar-point', params: { id } }) : undefined}
          onAnswer={(given, right) => setAnswers((a) => [...a, { key: q.key, kind: q.kind, topic: q.topic, right, given, answer: q.answer, shown: shownText(q) }])}
          onNext={() => (at === questions.length - 1 ? finish(answers) : setAt(at + 1))}
        />
        {sitting.practice ? <Text style={{ ...type.footnote, color: c.textSecondary }}>For practice. Your first try this week is the one kept.</Text> : null}
      </View>
    );
  })();

  return (
    <Screen title={`${name} test`}>
      <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, paddingBottom: space.xl, gap: space.l }}>
        {body}
        {result || (kept && !sitting.practice) ? <Button variant="secondary" label="Done" onPress={() => router.back()} /> : null}
      </ScrollView>
    </Screen>
  );
}
