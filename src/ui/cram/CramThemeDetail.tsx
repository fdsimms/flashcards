import { Stack } from 'expo-router';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { talkOf, type ThemeWord } from '../../core/cramThemes';
import { failureText } from '../../core/failure';
import type { Repo } from '../../db/repo';
import type { CramTheme, Language } from '../../reader/api';
import { talkTextStyle, type TextSize } from '../../reader/fonts';
import { LANGUAGES } from '../../reader/languages';
import { haptic } from '../haptics';
import { Card, ErrorNote, Group, Help, Icon, NavRow, Screen, Tappable, Text } from '../kit';
import { SheetScroll } from '../SheetScroll';
import { radius, smooth, space, type, usePaper } from '../theme';
import { useWordInDeck } from '../useWordInDeck';
import { TalkBody } from './CramTalk';
import { talkSizeMenu, useTalkSize } from './talkSize';
import { useTextFont } from '../textMenu';
import { useThemeState } from './themeStore';

type AddWords = (language: Language, deck: string, entries: { entry: string; meaning: string }[]) => Promise<'queued' | 'held' | undefined>;

/**
 * One theme from the ideas (CramThemes): the words of yours it uses (the ones already in this cram
 * checked), words you lack with a + to send each to Claude through the note queue (saving the note in the
 * editor is the approval), and its talking point (`TalkBody`): what you'll say, the questions the other person
 * may ask with your answer and the ones you could ask, each read aloud when tapped, with a word you
 * haven't studied underlined. Use keeps it on the cram it was asked for and goes on to planning's words
 * step, which adds its words, and says so if it can't. A line to say is changed once it's kept, from
 * the cram's page.
 */
export function CramThemeDetail({ repo, index, decks, add, onRehearse, onUse }: {
  repo: Repo;
  index: number;
  /** The decks Read & Listen has, to send a word to the one for the theme's language. */
  decks: { deck: string; language: Language }[];
  add: AddWords;
  /** Opens Situations on the theme: its title is the scene, its words are worked in and Claude steers by its questions. */
  onRehearse: (language: Language, theme: CramTheme, words: ThemeWord[]) => void;
  /** Keeps the theme on its cram, with its words for the words step; the screen says so if this throws. */
  onUse: (theme: CramTheme, words: ThemeWord[]) => Promise<void>;
}) {
  const { suggested } = useThemeState();
  const theme = suggested?.themes[index];
  const words = suggested?.wordsOf[index] ?? [];
  const [size, chooseSize] = useTalkSize();
  const themeText = useTextFont(suggested?.language);
  const using = useRef(false);
  const [keeping, setKeeping] = useState(false);
  const toolbar = (
    <Stack.Toolbar placement="right">
      {talkSizeMenu(size, chooseSize, themeText)}
      <Stack.Toolbar.Button accessibilityLabel="Use this talking point" disabled={!theme || keeping} onPress={() => {
        if (!theme || using.current) return;
        using.current = true;
        setKeeping(true);
        haptic.tap();
        onUse(theme, words)
          .catch((e) => Alert.alert("Couldn't use the talking point", failureText(e, { next: 'Try again.' })))
          .finally(() => { using.current = false; setKeeping(false); });
      }}>Use</Stack.Toolbar.Button>
    </Stack.Toolbar>
  );
  if (!suggested || !theme) {
    return (
      <Screen title="Theme" largeTitle={false}>
        <SheetScroll><Help>These ideas are gone. Go back and ask for ideas again.</Help></SheetScroll>
      </Screen>
    );
  }
  const deck = decks.find((d) => d.language === suggested.language)?.deck;
  return <Theme repo={repo} theme={theme} language={suggested.language} words={words} size={size} deck={deck} add={add} onRehearse={() => onRehearse(suggested.language, theme, words)} toolbar={toolbar} />;
}

function Theme({ repo, theme, language, words, size, deck, add, onRehearse, toolbar }: {
  repo: Repo;
  theme: CramTheme;
  language: Language;
  words: ThemeWord[];
  size: TextSize;
  deck: string | undefined;
  add: AddWords;
  onRehearse: () => void;
  toolbar: React.ReactNode;
}) {
  const c = usePaper();
  const [added, setAdded] = useState<Set<string>>(new Set());
  const inDeck = useWordInDeck(repo);
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const info = LANGUAGES[language];
  const unknown = theme.unknown ?? [];
  const addWord = async (word: string, meaning: string) => {
    if (busy || !deck) return;
    haptic.tap();
    setBusy(word);
    setProblem(undefined);
    try {
      await add(language, deck, [{ entry: word, meaning }]);
      setAdded((prev) => new Set(prev).add(word));
    } catch (e) {
      setProblem(failureText(e, { what: `Couldn't add ${word}.`, next: 'Try again.' }));
    } finally {
      setBusy(undefined);
    }
  };
  const overline = { ...type.overline, color: c.textSecondary };
  return (
    <Screen title={theme.title} largeTitle={false} toolbar={toolbar}>
      <SheetScroll>
        {theme.why ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{theme.why}</Text> : null}
        {words.length ? (
          <Card>
            <Text style={overline}>{words.length === 1 ? '1 of your words' : `${words.length} of your words`}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {words.map((w) => {
                const mine = w.kind === 'cram';
                return (
                  <View key={w.noteId} style={{ backgroundColor: mine ? c.accentFill : c.fill, borderRadius: radius.s, ...smooth, paddingVertical: space.xs + 1, paddingHorizontal: space.s + 1, flexDirection: 'row', alignItems: 'baseline', gap: space.xs + 2 }}>
                    {mine ? <Icon name="checkmark" size={12} color={c.accentInk} weight="bold" /> : null}
                    <Text style={{ ...talkTextStyle(info, size, 0.75), color: mine ? c.accentInk : c.text }}>{w.text}</Text>
                    <Text style={{ ...type.footnote, color: c.textSecondary }}>{w.english}</Text>
                  </View>
                );
              })}
            </View>
            {words.some((w) => w.kind === 'cram') ? <Help>Checked: already in this cram.</Help> : null}
          </Card>
        ) : null}
        {theme.new_words.length ? (
          <Card>
            <Text style={overline}>{theme.new_words.length === 1 ? '1 new word worth learning' : `${theme.new_words.length} new words worth learning`}</Text>
            {theme.new_words.map((w) => {
              const done = added.has(w.word);
              // Already in the deck (a new card not studied yet): nothing to send to Claude.
              const have = !done && inDeck(deck, w.word);
              return (
                <Tappable
                  key={w.word}
                  onPress={() => { void addWord(w.word, w.english); }}
                  disabled={done || have || !deck || !!busy}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: done || have || !deck || !!busy, busy: busy === w.word }}
                  accessibilityLabel={done ? `${w.word} added` : have ? `${w.word}, already in your deck` : `Add ${w.word}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 44 }}
                >
                  <Text style={{ ...talkTextStyle(info, size, 0.75), color: c.text }}>{w.word}</Text>
                  <Text style={{ ...type.subhead, color: c.textSecondary, flex: 1 }}>{w.english}</Text>
                  {have ? <Text style={{ ...type.footnote, color: c.textSecondary }}>In your deck</Text> : busy === w.word ? (
                    <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator size="small" color={c.accentInk} /></View>
                  ) : (
                    <Icon name={done ? 'checkmark.circle.fill' : 'plus.circle'} size={24} color={done ? c.goodInk : deck ? c.accentInk : c.textTertiary} />
                  )}
                </Tappable>
              );
            })}
            <Help>Claude fills in each word you add. Save each one in the note editor.</Help>
            {problem ? <ErrorNote message={problem} /> : null}
          </Card>
        ) : null}
        <Card style={{ gap: space.s }}>
          <TalkBody repo={repo} talk={talkOf(theme)} language={language} size={size} />
          {unknown.length ? <Help>A dotted word isn't one you've studied yet. Tap it for its meaning.</Help> : null}
        </Card>
        <Group>
          <NavRow first icon={{ name: 'bubble.left.and.bubble.right' }} label="Rehearse" detail="Claude asks about it, and you try your answers." onPress={() => { haptic.tap(); onRehearse(); }} />
        </Group>
      </SheetScroll>
    </Screen>
  );
}
