import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { LANGUAGE_ORDER } from '../reader/languages';
import { Loading, Screen } from '../ui/kit';
import { OnTable } from '../ui/look';
import { WeeklyTest } from '../ui/weeklyTest/WeeklyTest';

/** A weekly test in one language (`language`), from Today's plan and the Weekly tests card. */
export default function WeeklyTestRoute() {
  const { language } = useLocalSearchParams<{ language: string }>();
  const found = LANGUAGE_ORDER.find((l) => l === language);
  return <OnTable>{found ? <WeeklyTest language={found} /> : <Screen title="Weekly test"><Loading error="This test's language isn't one Franki knows." /></Screen>}</OnTable>;
}
