import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { LANGUAGE_ORDER } from '../reader/languages';
import { Loading, Screen } from '../ui/kit';
import { WeeklyTest } from '../ui/weeklyTest/WeeklyTest';

/** A weekly test in one language (`language`), from Today's plan and the Weekly tests card. */
export default function WeeklyTestRoute() {
  const { language } = useLocalSearchParams<{ language: string }>();
  const found = LANGUAGE_ORDER.find((l) => l === language);
  if (!found) return <Screen title="Weekly test"><Loading error="This test's language isn't one Franki knows." /></Screen>;
  return <WeeklyTest language={found} />;
}
