import React from 'react';
import { Alert, View } from 'react-native';
import { failureText } from '../../core/failure';
import { LANGUAGE_SETTING } from '../../core/serverCopy';
import { LANGUAGES } from '../../reader/languages';
import { DEFAULT_TEST_PREFS, questionsFor, TEST_MINUTES, TEST_QUESTIONS, type TestCadence, type TestLength, type TestPrefs, type TestQuestions } from '../../tools/weeklyTest';
import { saveTestPrefs, useWeeklyTests } from '../../tools/weeklyTestStorage';
import { Form, Unread } from '../Ghost';
import { Help, Screen, Section, SECTION_GAP, Segments, Text } from '../kit';
import { SheetScroll } from '../SheetScroll';
import { space, type, usePaper } from '../theme';
import { useLanguageDecks } from '../useWeeklyTestsDue';

type Often = TestCadence | 'off';

const QUESTIONS: { value: TestQuestions; label: string; help: string }[] = [
  { value: 'pick', label: 'Pick', help: 'Every question is answered by picking. No sound.' },
  { value: 'type', label: 'Pick, type', help: 'Answer by picking or typing. No sound.' },
  { value: 'listen', label: 'Pick, type, listen', help: 'Answer by picking or typing. Some sentences are played.' },
];

/** Settings, Weekly test (src/tools/weeklyTest.ts): which languages have one and how often, its length, and each language's kinds of question. */
export function WeeklyTestSettings() {
  const c = usePaper();
  const tests = useWeeklyTests();
  const languages = useLanguageDecks();
  const prefs = tests?.prefs ?? DEFAULT_TEST_PREFS;
  const save = async (next: TestPrefs) => {
    try {
      await saveTestPrefs(next);
    } catch (e) {
      Alert.alert("Couldn't save this setting", failureText(e, { next: 'Try again.' }));
    }
  };
  const setOften = (language: keyof TestPrefs['languages'], often: Often) => {
    const next = { ...prefs.languages };
    if (often === 'off') delete next[language]; else next[language] = often;
    void save({ ...prefs, languages: next });
  };
  return (
    <Screen title="Weekly test">
      <SheetScroll gap={SECTION_GAP}>
      <Form loading={!tests} gap={SECTION_GAP}>
        <Section
          title="Languages"
          footer={(
            <>
              <Help>A test asks about the grammar and words you've been studying. Your answers in a test don't change when cards come up.</Help>
              <Help>A test shows in Today's plan from Monday until the week ends. One you skip isn't carried over.</Help>
            </>
          )}
        >
          {languages.length ? (
            <View style={{ gap: space.xl }}>
              {languages.map((l) => {
                const questions = questionsFor(prefs, l.language);
                return (
                  <View key={l.language} style={{ gap: space.m }}>
                    <Text style={{ ...type.body, color: c.text }}>{LANGUAGES[l.language].name}</Text>
                    <Segments<Often>
                      options={[{ value: 'off', label: 'Off' }, { value: 'weekly', label: 'Every week' }, { value: 'fortnightly', label: 'Every 2 weeks' }]}
                      value={prefs.languages[l.language] ?? 'off'}
                      onChange={(often) => setOften(l.language, often)}
                    />
                    {prefs.languages[l.language] ? (
                      <>
                        <Text style={{ ...type.footnote, color: c.textSecondary }}>Questions</Text>
                        <Segments<TestQuestions>
                          options={QUESTIONS}
                          value={questions}
                          onChange={(next) => void save({ ...prefs, questions: { ...prefs.questions, [l.language]: next } })}
                        />
                        <Text style={{ ...type.footnote, color: c.textSecondary }}>{QUESTIONS.find((q) => q.value === questions)?.help}</Text>
                      </>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : (
            <Help>{`None of your decks is set to a language yet. To get a test here, name a deck for its language (e.g. Thai), or choose it in ${LANGUAGE_SETTING}.`}</Help>
          )}
        </Section>
        <Section title="Length" footer={<Help>The week you finish a level of a course, the test is Full and covers the whole level.</Help>}>
          <Segments<TestLength>
            options={(['short', 'full'] as const).map((l) => ({
              value: l,
              label: `${l === 'short' ? 'Short' : 'Full'}: ${TEST_QUESTIONS[l]}`,
              accessibilityLabel: `${l === 'short' ? 'Short' : 'Full'}, ${TEST_QUESTIONS[l]} questions, about ${TEST_MINUTES[l]} minutes`,
            }))}
            value={prefs.length}
            onChange={(length) => void save({ ...prefs, length })}
          />
          <Unread><Help>{`${TEST_QUESTIONS[prefs.length]} questions, about ${TEST_MINUTES[prefs.length]} minutes.`}</Help></Unread>
        </Section>
      </Form>
      </SheetScroll>
    </Screen>
  );
}
