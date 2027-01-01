import { useRouter } from 'expo-router';
import React from 'react';
import { Alert } from 'react-native';
import { failureText } from '../core/failure';
import { saveCatchUp, useCatchUpPrefs, useCatchUpStatus } from './catchUpPrefs';
import { Banner } from './kit';
import { Reveal } from './motion';
import { useTheme } from './theme';
import { useStudyToday } from './vacationPrefs';

/** Today's card while catching up (src/core/catchUp.ts). A tap opens the setting. */
export function CatchUpCard() {
  const c = useTheme();
  const router = useRouter();
  const prefs = useCatchUpPrefs();
  const status = useCatchUpStatus();
  const { today } = useStudyToday();
  if (!prefs || !status) return null;
  const { waiting, lifted } = status;
  const reviews = waiting ? `${waiting.toLocaleString()} more ${waiting === 1 ? 'review is' : 'reviews are'} waiting.` : '';
  const more = async () => {
    try {
      await saveCatchUp({ ...prefs, liftedDay: today });
    } catch (e) {
      Alert.alert("Couldn't save this setting", failureText(e, { next: 'Try again.' }));
    }
  };
  return (
    <Reveal>
      <Banner
        icon="arrow.counterclockwise"
        iconColor={c.accent}
        title="Catching up"
        hint={['New cards are paused.', lifted ? 'Every review due today is offered.' : reviews].filter(Boolean).join('\n')}
        action={waiting && !lifted ? { label: 'Review more today', onPress: more } : undefined}
        onPress={() => router.push('/catch-up')}
        accessibilityHint="Opens Catching up"
      />
    </Reveal>
  );
}
