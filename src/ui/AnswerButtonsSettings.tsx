import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { ANSWER_BUTTON_CHOICES, type AnswerButtons } from '../core/answerButtons';
import { failureText } from '../core/failure';
import type { Repo } from '../db/repo';
import { CheckRow, Group, Help, Screen, Section, SECTION_GAP } from './kit';
import { space, readable } from './theme';

/** Settings, Answer buttons: which of Again, Hard, Good and Easy Review shows after the answer, for every deck. */
export function AnswerButtonsSettings({ repo }: { repo: Repo }) {
  const [buttons, setButtons] = useState<AnswerButtons>();
  useFocusEffect(useCallback(() => { repo.answerButtons().then(setButtons).catch(() => undefined); }, [repo]));

  // Saved first, then shown, so the screen never shows a setting that isn't stored.
  const choose = async (value: AnswerButtons) => {
    try {
      await repo.saveAnswerButtons(value);
      setButtons(value);
    } catch (e) {
      Alert.alert("Couldn't save this setting", failureText(e, { next: 'Try again.' }));
    }
  };

  return (
    <Screen title="Answer buttons">
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.xl, gap: SECTION_GAP }}>
        <Section
          footer={(
            <>
              <Help>
                Applies to every deck. Press Again for any card you didn't remember, even one you nearly had: it's the answer the
                schedule cares about most.
              </Help>
              <Help>
                After a change, run Optimize on each deck once you've used the new buttons for a few weeks.
              </Help>
            </>
          )}
        >
          <Group accessibilityRole="radiogroup">
            {ANSWER_BUTTON_CHOICES.map((choice, i) => (
              <CheckRow
                key={choice.value}
                first={i === 0}
                label={choice.label}
                hint={choice.hint}
                selected={buttons === choice.value}
                onPress={() => void choose(choice.value)}
              />
            ))}
          </Group>
        </Section>
      </ScrollView>
    </Screen>
  );
}
