import { useRouter } from 'expo-router';
import React, { useDeferredValue, useMemo, useState } from 'react';
import { View } from 'react-native';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { caseName, governorId } from '../../tools/cases';
import { grammarBook, pageRoute } from '../../tools/grammarBook/book';
import { foundNothing, lookUp, type Reading } from '../../tools/grammarBook/lookUp';
import { shownStress } from '../../tools/russian/stress';
import { Chip, EmptyState, Field, Group, Help, Screen, Section, SECTION_GAP, Text } from '../kit';
import { LanguageTitle } from '../LanguageLine';
import { PlayPill } from '../PlayButton';
import { SheetScroll } from '../SheetScroll';
import { radius, smooth, space, type, useTheme } from '../theme';
import { useGrammarGlossing } from '../useGrammarGlossing';
import { useKeyboardScroll } from '../useKeyboardScroll';
import { BookRow, MarkedText, PageRow } from './BookRow';
import { BookSentence } from './BookSentence';
import { ClassifierLookedUp, CountedWith } from './ClassifierParts';
import { SmallWordUses, WaysToSay } from './SmallWordParts';
import { useBook, type LearnersBook } from './useBook';

/**
 * Look something up in a language's grammar book: a form met somewhere ("okna"), an ending ("-ach"), a word that takes
 * a case ("bez") or a page's name; in Thai a small word (แล้ว), a noun or its classifier, or English with more than one way
 * to say it ("can"). Forms, endings and nouns are found among the words in the learner's deck, all on the phone.
 */
export function BookLookUp({ language, initial = '' }: { language: Language; initial?: string }) {
  const [typed, setTyped] = useState(initial);
  const learner = useBook(language);
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const says = grammarBook(language)?.lookUp;
  const examples = says?.examples ?? [];
  return (
    <Screen>
      <SheetScroll
        gap={SECTION_GAP}
        keyboard={bottomPadding}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        {...scrollProps}
        top={(
          <View style={{ gap: space.m }}>
            <LanguageTitle language={language}>Look it up</LanguageTitle>
            <Field
              label={says?.field ?? 'A word'}
              compact
              keyboardLanguage={LANGUAGES[language].speech}
              placeholder={examples.length ? `e.g. ${examples[0]}` : undefined}
              value={typed}
              onChangeText={setTyped}
              autoFocus={!initial}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              clearButtonMode="while-editing"
              returnKeyType="search"
            />
            {typed.trim() ? null : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                {examples.map((e) => <Chip key={e} label={e} accessibilityLabel={`Look up ${e}`} onPress={() => setTyped(e)} />)}
              </View>
            )}
          </View>
        )}
      >
        <Found language={language} typed={typed} learner={learner} />
      </SheetScroll>
    </Screen>
  );
}

function Found({ language, typed, learner }: { language: Language; typed: string; learner: LearnersBook }) {
  const c = useTheme();
  const { onPlayWord } = useGrammarGlossing();
  // Looked up a moment after the letters are drawn: a big deck's forms are a few thousand.
  const asked = useDeferredValue(typed);
  const found = useMemo(() => lookUp(language, learner.words, learner.counted, asked), [language, learner.words, learner.counted, asked]);
  const says = grammarBook(language)?.lookUp;
  if (!asked.trim()) return <EmptyState icon="text.magnifyingglass" title="Type a word" body={says?.empty} />;
  if (foundNothing(found)) {
    // The deck may still be being read, and a form is only found there.
    if (!learner.loaded) return null;
    return <EmptyState icon="text.magnifyingglass" title={`Nothing found for "${asked.trim()}"`} body={asked.trim().startsWith('-') ? 'None of your words has a form ending this way.' : says?.nothing} />;
  }
  return (
    <>
      {found.small ? <SmallWordUses language={language} word={found.small} onPlay={onPlayWord} /> : null}
      {found.ways ? <WaysToSay language={language} ways={found.ways} title={`Ways to say "${asked.trim()}"`} /> : null}
      {found.classifier ? <ClassifierLookedUp language={language} row={found.classifier} onPlay={onPlayWord} /> : null}
      {found.nouns.map((n) => <CountedWith key={n.noteId} language={language} noun={n} onPlay={onPlayWord} />)}
      {found.governors.map((g) => (
        <Section key={governorId(g)} title="It takes">
          <Group>
            <BookRow first right={<PlayPill label={`Play "${g.example.text}"`} onPlay={() => onPlayWord(g.example.text, language)} />}>
              <Text style={{ ...type.body, fontWeight: '600', color: c.text }}>{caseName(g.case)}</Text>
              <Text style={{ ...type.subhead, color: c.textSecondary }}>{`${shownStress(language, g.word)}: ${g.meaning}`}</Text>
              <BookSentence language={language} marked={g.example.text} english={g.example.translation} />
            </BookRow>
            <CasePage language={language} of={g.case} />
          </Group>
        </Section>
      ))}
      {found.words.map(({ word, readings }) => (
        <Section key={word.noteId} title="It can be">
          <Help>{word.meaning ? `From ${word.stressed ?? word.word}, ${word.meaning}` : `From ${word.stressed ?? word.word}`}</Help>
          <Readings readings={readings} language={language} />
        </Section>
      ))}
      {found.yo ? (
        <View style={{ backgroundColor: c.fill, borderRadius: radius.l, ...smooth, padding: space.l }}>
          <MarkedText language={language} text={found.yo} style={type.callout} />
        </View>
      ) : null}
      {found.endings.length ? (
        <Section title="On your words it is">
          <Readings readings={found.endings.map((e) => e.reading)} samples={found.endings.map((e) => e.samples)} language={language} />
        </Section>
      ) : null}
      {found.pages.length ? (
        <Section title="Pages">
          <Group>{found.pages.map((p, i) => <PageRow key={p.id} first={i === 0} id={p.id} name={p.name} note={p.note} />)}</Group>
        </Section>
      ) : null}
    </>
  );
}

/** What a form or an ending can be, each opening its page. `samples` are a few of the learner's words with the ending; a form typed without its ё is shown with it. */
function Readings({ readings, samples, language }: { readings: readonly Reading[]; samples?: readonly (readonly string[])[]; language: Language }) {
  const c = useTheme();
  const router = useRouter();
  return (
    <Group>
      {readings.map((r, i) => {
        const words = samples?.[i]?.join(', ') ?? r.dotted;
        return (
          <BookRow key={r.key} first={i === 0} accessibilityLabel={[r.name, r.use, r.after, words].filter(Boolean).join('. ')} onPress={r.page ? () => router.push(pageRoute(r.page!)) : undefined}>
            <Text style={{ ...type.body, fontWeight: '600', color: c.text }}>{r.name}</Text>
            {r.use ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{r.use}</Text> : null}
            {r.after ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{r.after}</Text> : null}
            {words ? <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.body, color: c.accentInk }}>{words}</Text> : null}
          </BookRow>
        );
      })}
    </Group>
  );
}

/** The page of the case a word takes. */
function CasePage({ language, of }: { language: Language; of: string }) {
  const guide = grammarBook(language)?.cases.find((g) => g.case === of);
  return guide?.page ? <PageRow id={guide.page} name={`About the ${of}`} note={guide.use} /> : null;
}
