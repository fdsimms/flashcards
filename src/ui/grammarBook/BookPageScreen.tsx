import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import type { Api } from '../../reader/api';
import { bookPage, grammarBook, relatedPages, type BookPage } from '../../tools/grammarBook/book';
import { contrastText } from '../../tools/grammarBook/contrastPage';
import { usesText } from '../../tools/grammarBook/smallWords';
import { Button, Help, PageTitle, Screen, SECTION_GAP, Text } from '../kit';
import { GrammarExplanation } from '../reader/GrammarExplanation';
import { SheetScroll } from '../SheetScroll';
import { readable, space, type, usePaper } from '../theme';
import { useGrammarGlossing } from '../useGrammarGlossing';
import { AskAboutPage } from './AskAboutPage';
import { AdjectiveOnYours, AllCases, AllGovernors } from './CaseParts';
import { CompareWith } from './CompareWith';
import { ContrastWords, OtherLanguages } from './PageParts';
import { AllOfDai } from './SmallWordParts';
import { useBook } from './useBook';

/** A page of the grammar book's own (`OwnPage`): something worth reading that isn't a point with a card. Everything on it is in the app; Read & Listen adds its words' meanings and Ask Claude. */
export function BookPageScreen({ id, api }: { id: string; api: Api | null }) {
  const page = bookPage(id);
  if (!page?.own) {
    return (
      <Screen title="Grammar">
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>
          <Help>This page isn't in this version of the app. Update the app to see it.</Help>
        </ScrollView>
      </Screen>
    );
  }
  return <OwnPageScreen page={page} own={page.own} api={api} />;
}

function OwnPageScreen({ page, own, api }: { page: BookPage; own: NonNullable<BookPage['own']>; api: Api | null }) {
  const c = usePaper();
  const router = useRouter();
  const glossing = useGrammarGlossing();
  const { language } = page;
  const learner = useBook(language);
  const cases = grammarBook(language)?.cases ?? [];
  const play = glossing.onPlayWord;
  const { contrast } = own;
  const practice = own.practice?.tool === 'grammar' && !api ? undefined : own.practice;
  return (
    <Screen>
      <SheetScroll gap={SECTION_GAP} top={<PageTitle>{page.name}</PageTitle>}>
        <View style={{ gap: space.l }}>
          <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text }}>{page.note}</Text>
          {own.explanation ? <GrammarExplanation language={language} explanation={own.explanation} glossing={api ? { api, ...glossing } : undefined} /> : null}
        </View>
        {contrast ? <ContrastWords language={language} set={contrast} onPlay={play} /> : null}
        {own.shows === 'cases' ? <AllCases language={language} cases={cases} words={learner.words} loaded={learner.loaded} /> : null}
        {own.shows === 'adjectives' ? <AdjectiveOnYours language={language} cases={cases} words={learner.words} /> : null}
        {own.shows === 'governors' ? <AllGovernors language={language} onPlay={play} /> : null}
        {own.shows === 'dai' ? <AllOfDai language={language} learner={learner} onPlay={play} /> : null}
        <OtherLanguages page={page.id} languages={learner.languages} readerOn={!!api} />
        <CompareWith pages={relatedPages(page.id)} />
        <View style={{ gap: space.m }}>
          {practice ? <Button label={practice.label} onPress={() => router.push({ pathname: '/tool', params: { id: practice.tool, ...practice.params } })} /> : null}
          {api ? <AskAboutPage api={api} page={{ language, name: page.name, explanation: own.explanation || (contrast ? contrastText(contrast) : usesText(page.id)) }} /> : null}
        </View>
      </SheetScroll>
    </Screen>
  );
}
