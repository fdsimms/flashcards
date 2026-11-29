import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { ScrollView } from 'react-native';
import { cramLanguageOf } from '../core/cram';
import { useApp } from '../ui/AppContext';
import { CramQuestions } from '../ui/cram/CramQuestions';
import { useTalkSize } from '../ui/cram/talkSize';
import { Loading, Screen } from '../ui/kit';
import { readable, space } from '../ui/theme';
import { useCollection, useCrams } from '../ui/useCrams';
import { useKeyboardScroll } from '../ui/useKeyboardScroll';

/** The questions for the tutor kept on the cram `id` (its page's Your plan): how to say something, a grammar point. */
export default function CramQuestionsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { repo } = useApp();
  const { crams } = useCrams(repo);
  const collection = useCollection(repo);
  const [size] = useTalkSize();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const cram = crams.find((x) => x.id === id);
  if (!cram || !collection.loaded) return <Screen title="Questions for your tutor" largeTitle={false}><Loading /></Screen>;
  return (
    <Screen title="Questions for your tutor" largeTitle={false}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={{ ...readable, padding: space.l, paddingBottom: space.l + bottomPadding, gap: space.m }} {...scrollProps}>
        <CramQuestions repo={repo} cram={cram} language={cramLanguageOf(cram, collection.notes)} size={size} />
      </ScrollView>
    </Screen>
  );
}
