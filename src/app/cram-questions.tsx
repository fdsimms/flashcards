import { Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { ScrollView } from 'react-native';
import { cramLanguageOf } from '../core/cram';
import { LANGUAGES } from '../reader/languages';
import { useApp } from '../ui/AppContext';
import { CramQuestions } from '../ui/cram/CramQuestions';
import { talkSizeMenu, useTalkSize } from '../ui/cram/talkSize';
import { useTextFont } from '../ui/textMenu';
import { Loading, Screen } from '../ui/kit';
import { readable, space } from '../ui/theme';
import { useCollection, useCrams } from '../ui/useCrams';
import { useKeyboardScroll } from '../ui/useKeyboardScroll';

/** The questions to ask kept on the cram `id` (its page's Your plan): how to say something, a grammar point. */
export default function CramQuestionsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { repo } = useApp();
  const { crams } = useCrams(repo);
  const collection = useCollection(repo);
  const [size, chooseSize] = useTalkSize();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const cram = crams.find((x) => x.id === id);
  const language = cram && collection.loaded ? cramLanguageOf(cram, collection.notes) : undefined;
  const font = useTextFont(language);
  if (!cram || !collection.loaded) return <Screen title="Questions" largeTitle={false}><Loading /></Screen>;
  return (
    <Screen title={`Questions about ${language ? LANGUAGES[language].name : 'the language'}`} largeTitle={false} toolbar={<Stack.Toolbar placement="right">{talkSizeMenu(size, chooseSize, font)}</Stack.Toolbar>}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={{ ...readable, padding: space.l, paddingBottom: space.l + bottomPadding, gap: space.m }} {...scrollProps}>
        <CramQuestions repo={repo} cram={cram} language={language} size={size} />
      </ScrollView>
    </Screen>
  );
}
