import { Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { LANGUAGES } from '../reader/languages';
import { useApp } from '../ui/AppContext';
import { CramQuestions } from '../ui/cram/CramQuestions';
import { talkSizeMenu, useTalkSize } from '../ui/cram/talkSize';
import { useTextFont } from '../ui/textMenu';
import { sampleCram } from '../ui/cram/sampleCram';
import { Screen } from '../ui/kit';
import { OnTable } from '../ui/look';
import { SheetScroll, SheetSkeleton } from '../ui/SheetScroll';
import { useCramAndLanguage } from '../ui/useCrams';
import { useKeyboardScroll } from '../ui/useKeyboardScroll';

/** What the page is drawn from until the cram is read. */
const SAMPLE = sampleCram();

/** The questions to ask kept on the cram `id` (its page's Your plan): how to say something, a grammar point. */
export default function CramQuestionsRoute() {
  return <OnTable><Questions /></OnTable>;
}

function Questions() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { repo } = useApp();
  const [size, chooseSize] = useTalkSize();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const { cram, language, waiting } = useCramAndLanguage(repo, id);
  const font = useTextFont(language);
  if (!cram || waiting) {
    return (
      <Screen title="Questions" largeTitle={false}>
        <SheetSkeleton><CramQuestions repo={repo} cram={cram ?? SAMPLE} language={language} size={size} /></SheetSkeleton>
      </Screen>
    );
  }
  return (
    <Screen title={`Questions about ${language ? LANGUAGES[language].name : 'the language'}`} largeTitle={false} toolbar={<Stack.Toolbar placement="right">{talkSizeMenu(size, chooseSize, font)}</Stack.Toolbar>}>
      <SheetScroll keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" keyboard={bottomPadding} {...scrollProps}>
        <CramQuestions repo={repo} cram={cram} language={language} size={size} />
      </SheetScroll>
    </Screen>
  );
}
