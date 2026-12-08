import React, { useEffect, useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { showActionSheet } from './actionSheet';
import { failureText } from '../core/failure';
import { ANSWER_ACTIONS, GESTURE_ACTION_LABELS, gesturesFrom, QUESTION_ACTIONS, type GestureAction, type GestureSettings } from '../core/gestures';
import type { Repo } from '../db/repo';
import { haptic } from './haptics';
import { Group, Help, NavRow, Screen, Section, SECTION_GAP, SwitchRow } from './kit';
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
  const choose = (title: string, allowed: GestureAction[], current: GestureAction, apply: (a: GestureAction) => GestureSettings) => {
    haptic.tap();
    const labels = allowed.map((a) => GESTURE_ACTION_LABELS[a]);
    showActionSheet({ title, options: [...labels, 'Cancel'], cancelButtonIndex: labels.length }, (i) => {
      if (i < allowed.length && allowed[i] !== current) void save(apply(allowed[i]));
    });
  };
  const label = (a: GestureAction) => GESTURE_ACTION_LABELS[a];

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
                <NavRow label="Swipe left" detail={label(g.swipeLeft)} onPress={() => choose('Swipe left on the answer', ANSWER_ACTIONS, g.swipeLeft, (a) => ({ ...g, swipeLeft: a }))} />
                <NavRow label="Swipe right" detail={label(g.swipeRight)} onPress={() => choose('Swipe right on the answer', ANSWER_ACTIONS, g.swipeRight, (a) => ({ ...g, swipeRight: a }))} />
              </>
            ) : null}
          </Group>
        </Section>
        {(['question', 'answer'] as const).map((side) => (
          <Section key={side} title={`Tap on the ${side}`}>
            <Group>
              {THIRDS.map((third, i) => {
                const taps = side === 'question' ? g?.questionTaps : g?.answerTaps;
                return (
                  <NavRow
                    key={third}
                    first={i === 0}
                    label={third}
                    loading={!g}
                    detail={taps ? label(taps[i]) : undefined}
                    onPress={() => {
                      if (!g || !taps) return;
                      const next = [...taps] as GestureSettings['questionTaps'];
                      choose(`Tap the ${side}'s ${third.toLowerCase()} third`, side === 'question' ? QUESTION_ACTIONS : ANSWER_ACTIONS, taps[i], (a) => {
                        next[i] = a;
                        return side === 'question' ? { ...g, questionTaps: next } : { ...g, answerTaps: next };
                      });
                    }}
                  />
                );
              })}
            </Group>
          </Section>
        ))}
        <Help>Left, middle and right are the card's thirds. A tap on a link, a play button or a field still does what it does, and holding a word still looks it up.</Help>
      </ScrollView>
    </Screen>
  );
}
