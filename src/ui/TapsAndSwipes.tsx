import React, { useEffect, useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { failureText } from '../core/failure';
import { ANSWER_ACTIONS, GESTURE_ACTION_LABELS, gesturesFrom, QUESTION_ACTIONS, type GestureAction, type GestureSettings } from '../core/gestures';
import type { Repo } from '../db/repo';
import { Group, Help, Screen, Section, SECTION_GAP, SwitchRow } from './kit';
import { PickerRow } from './SettingRows';
import { readable, space } from './theme';

const THIRDS = ['Left', 'Middle', 'Right'] as const;

/**
 * Settings, Decks and cards, Taps and swipes (src/core/gestures.ts): Swipe to answer, which turns
 * swiping on for Review and Practice, what a swipe left and right does in Review, and what a tap on
 * each third of the card does on the question and on the answer, as AnkiMobile lets you choose.
 * Saved on the phone as each is picked.
 */
export function TapsAndSwipes({ repo }: { repo: Repo }) {
  const [g, setG] = useState<GestureSettings>();
  const [swipe, setSwipe] = useState<boolean>();
  useEffect(() => {
    repo.gestures().then((s) => setG(gesturesFrom(s)), () => setG(gesturesFrom(null)));
    repo.swipeToRate().then(setSwipe, () => setSwipe(false));
  }, [repo]);

  // Saved first, then shown, so the screen never shows a setting that isn't stored.
  const save = async (next: GestureSettings) => {
    try {
      await repo.saveGestures(JSON.stringify(next));
      setG(next);
    } catch (e) {
      Alert.alert("Couldn't save this setting", failureText(e, { next: 'Try again.' }));
    }
  };
  // The actions a gesture can be given, as the native menu lists them.
  const options = (allowed: GestureAction[]) => allowed.map((a) => ({ value: a, label: GESTURE_ACTION_LABELS[a] }));

  return (
    <Screen title="Taps and swipes">
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { gap: SECTION_GAP, padding: space.l }]}>
        <Section title="Swipe on the answer" footer={<Help>Up and down scroll the card. Practice's cards swipe for Got it and Missed it.</Help>}>
          <Group>
            <SwitchRow
              first
              label="Swipe to answer"
              hint="After the answer is shown, drag the card left or right."
              value={!!swipe}
              onValueChange={(on) => {
                repo.saveSwipeToRate(on).then(() => setSwipe(on), (e) => Alert.alert("Couldn't save this setting", failureText(e, { next: 'Try again.' })));
              }}
            />
            {swipe && g ? (
              <>
                <PickerRow label="Swipe left" options={options(ANSWER_ACTIONS)} value={g.swipeLeft} onChange={(a) => void save({ ...g, swipeLeft: a })} />
                <PickerRow label="Swipe right" options={options(ANSWER_ACTIONS)} value={g.swipeRight} onChange={(a) => void save({ ...g, swipeRight: a })} />
              </>
            ) : null}
          </Group>
        </Section>
        {g ? (['question', 'answer'] as const).map((side) => {
          const taps = side === 'question' ? g.questionTaps : g.answerTaps;
          return (
            <Section key={side} title={`Tap on the ${side}`}>
              <Group>
                {THIRDS.map((third, i) => (
                  <PickerRow
                    key={third}
                    first={i === 0}
                    label={third}
                    options={options(side === 'question' ? QUESTION_ACTIONS : ANSWER_ACTIONS)}
                    value={taps[i]}
                    onChange={(a) => {
                      const next = [...taps] as GestureSettings['questionTaps'];
                      next[i] = a;
                      void save(side === 'question' ? { ...g, questionTaps: next } : { ...g, answerTaps: next });
                    }}
                  />
                ))}
              </Group>
            </Section>
          );
        }) : null}
        <Help>Left, middle and right are the card's thirds. A tap on a link, a play button or a field still does what it does, and holding a word still looks it up.</Help>
      </ScrollView>
    </Screen>
  );
}
