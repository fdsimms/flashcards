import React from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { failureText } from '../../core/failure';
import { LANGUAGES } from '../../reader/languages';
import { TEST_MINUTES, TEST_QUESTIONS, type TestCadence, type TestLength, type TestPrefs } from '../../tools/weeklyTest';
import { saveTestPrefs, useWeeklyTests } from '../../tools/weeklyTestStorage';
import { Card, Group, Help, Loading, Screen, Section, SECTION_GAP, Segments, SwitchRow, Text } from '../kit';
import { readable, space, type, useTheme } from '../theme';
import { useLanguageDecks } from '../useWeeklyTestsDue';

type Often = TestCadence | 'off';

/** Settings, Weekly test (src/tools/weeklyTest.ts): which languages have one and how often, its length, and whether it plays sentences. */
export function WeeklyTestSettings() {
  const c = useTheme();
  const tests = useWeeklyTests();
  const languages = useLanguageDecks();
  if (!tests) return <Screen title="Weekly test"><Loading /></Screen>;
  const prefs = tests.prefs;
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
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.xl, gap: SECTION_GAP }}>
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
            <Card>
              {languages.map((l) => (
                <View key={l.language} style={{ gap: space.s }}>
                  <Text style={{ ...type.body, color: c.text }}>{LANGUAGES[l.language].name}</Text>
                  <Segments<Often>
                    options={[{ value: 'off', label: 'Off' }, { value: 'weekly', label: 'Every week' }, { value: 'fortnightly', label: 'Every 2 weeks' }]}
                    value={prefs.languages[l.language] ?? 'off'}
                    onChange={(often) => setOften(l.language, often)}
                  />
                </View>
              ))}
            </Card>
          ) : (
            <Help>No deck is in a language yet. A deck named for its language, or chosen in Settings, Read & Listen, gets a test here.</Help>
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
          <Help>{`${TEST_QUESTIONS[prefs.length]} questions, about ${TEST_MINUTES[prefs.length]} minutes.`}</Help>
        </Section>
        <Section footer={<><Help>Turn off Listening questions to take a test without sound.</Help><Help>Turn off Typed questions to answer every question by picking. Listening questions are typed, so they stop too.</Help></>}>
          <Group>
            <SwitchRow first label="Listening questions" value={prefs.listening} onValueChange={(listening) => void save({ ...prefs, listening })} />
            <SwitchRow label="Typed questions" value={prefs.typing} onValueChange={(typing) => void save({ ...prefs, typing })} />
          </Group>
        </Section>
      </ScrollView>
    </Screen>
  );
}
