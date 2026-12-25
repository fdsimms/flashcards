import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import type { Api } from '../../reader/api';
import { bookPage, grammarBook, relatedPages, type BookPage } from '../../tools/grammarBook/book';
import { pageText } from '../../tools/grammarBook/pageText';
import { Button, Help, Screen, SECTION_GAP, Text } from '../kit';
import { LanguageTitle } from '../LanguageLine';
import { GrammarExplanation } from '../reader/GrammarExplanation';
import { SheetScroll } from '../SheetScroll';
import { readable, space, type, usePaper } from '../theme';
import { useGrammarGlossing } from '../useGrammarGlossing';
import { AskAboutPage } from './AskAboutPage';
import { AdjectiveOnYours, AllCases, AllGovernors } from './CaseParts';
import { GoingPlaces } from './GoingParts';
import { ContrastWords, OtherLanguages } from './PageParts';
import { RelatedPages } from './RelatedPages';
import { AllOfDai } from './SmallWordParts';
import { StressPairs } from './StressParts';
import { useBook } from './useBook';
import { VerbPairs } from './VerbPairParts';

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
  const text = (words: string) => <GrammarExplanation language={language} explanation={words} page={page.id} glossing={api ? { api, ...glossing } : undefined} />;
  return (
    <Screen>
      <SheetScroll gap={SECTION_GAP} top={<LanguageTitle language={language}>{page.name}</LanguageTitle>}>
        <View style={{ gap: space.l }}>
          <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text }}>{page.note}</Text>
          {own.explanation ? text(own.explanation) : null}
        </View>
        {contrast ? <ContrastWords language={language} set={contrast} onPlay={play} /> : null}
        {own.shows === 'cases' ? <AllCases language={language} cases={cases} words={learner.words} loaded={learner.loaded} /> : null}
        {own.shows === 'adjectives' ? <AdjectiveOnYours language={language} cases={cases} words={learner.words} /> : null}
        {own.shows === 'governors' ? <AllGovernors language={language} onPlay={play} /> : null}
        {own.shows === 'dai' ? <AllOfDai language={language} learner={learner} onPlay={play} /> : null}
        {own.shows === 'pairs' ? <VerbPairs language={language} learner={learner} onPlay={play} /> : null}
        {own.shows === 'going' ? <GoingPlaces language={language} onPlay={play} /> : null}
        {own.shows === 'stress' ? <StressPairs language={language} api={api} /> : null}
        {own.more ? <View style={{ gap: space.l }}>{text(own.more)}</View> : null}
        <OtherLanguages page={page.id} languages={learner.languages} readerOn={!!api} />
        <RelatedPages pages={relatedPages(page.id)} />
        <View style={{ gap: space.m }}>
          {practice ? <Button label={practice.label} onPress={() => router.push({ pathname: '/tool', params: { id: practice.tool, ...practice.params } })} /> : null}
          {api ? <AskAboutPage api={api} page={{ language, name: page.name, explanation: pageText(own) }} /> : null}
        </View>
      </SheetScroll>
    </Screen>
  );
}
