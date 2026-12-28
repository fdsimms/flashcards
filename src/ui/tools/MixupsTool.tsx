import { Stack } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { failureText } from '../../core/failure';
import { hasThai, japaneseFont, romanLanguage, thaiTextStyle } from '../../core/script';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { studiedNoteIds } from '../../core/progress';
import { mixupQuestion, mixupSet, nextMixup, SIMILAR_MODES, similarModeIn, type MixupQuestion, type MixupSet, type MixupWord, type SimilarMode } from '../../tools/mixups';
import { ghostWords, nothing } from '../../core/ghost';
import { Real } from '../Ghost';
import { haptic } from '../haptics';
import { AnswerChoice, ChoiceLine } from '../AnswerChoice';
import { type AnswerState, EmptyState, ErrorNote, Help, Text } from '../kit';
import type { CardMotion } from '../SwipeCard';
import { space, type, useTheme } from '../theme';
import { useLanguageFont } from '../AppFont';
import { useWordAudio } from '../useWordAudio';
import type { ToolScreenProps } from './index';
import { CardSkeleton, PickSkeleton } from './CardSkeleton';
import { ListenPrompt, PickFooter, PracticeCard } from './PracticeCard';
import { PlayButton, Status, ToolScreen, useToolLanguage, useToolPref } from './ToolScreen';
import { SentenceMode } from './SentenceMode';
import { SortMode } from './SortMode';
import { useRetries } from './useRetries';
import { RomanizationButton, RomanOnly, useRomanShown } from '../Romanization';

/** The four ways, in the header's menu. */
const MODES: { value: SimilarMode; label: string }[] = [{ value: 'meaning', label: 'By meaning' }, { value: 'ear', label: 'By ear' }, { value: 'pairs', label: 'Your pairs' }, { value: 'sentence', label: 'In a sentence' }, { value: 'sort', label: 'Sort meanings' }];

/** A word's romanization (or reading) and meaning as one string, for the spoken label; shown on separate lines. */
const detail = (w: MixupWord) => [w.roman, w.meaning].filter(Boolean).join(', ');

/**
 * Similar words (src/tools/mixups.ts), as Review's card (PracticeCard.tsx): the question is the card,
 * the choices are footer buttons, and Tell them apart is in the header's menu. A meaning and the word for it among its look-alikes or the
 * words linked to it as ones you mix up, or a word played and which of its sound-alikes it was.
 * Opened from Review's session end with the words just missed (`notes`, a JSON list of note ids, and `mode`), it asks those first. A miss
 * comes back a few questions later. The last two modes are on Which word fits' sets, and off in the menu for a language with none: In a
 * sentence (SentenceMode.tsx) and Sort meanings (SortMode.tsx); a link to the old `contrast` tool opens it (tools.ts, `toolLink`). Nothing here grades a card.
 */
export function MixupsTool({ tool, repo, params }: ToolScreenProps) {
  const [savedLanguage, setLanguage] = useToolLanguage(tool);
  const [savedMode, setMode] = useToolPref('mixupMode');
  // Opened with words to practice: their language and mode, until another is chosen here.
  const opened = useMemo(() => {
    let focus: string[] = [];
    try { focus = JSON.parse(params.notes ?? '[]') as string[]; } catch { /* none */ }
    const mode = SIMILAR_MODES.find((m) => m === params.mode);
    const language = tool.languages.find((l) => l === params.language);
    return { focus, mode, language };
  }, [params.notes, params.mode, params.language, tool.languages]);
  const [override, setOverride] = useState(opened);
  const language = override.language ?? savedLanguage;
  const mode = override.mode ?? savedMode;
  const focus = override.language === language && override.mode === mode ? override.focus : [];

  const [set, setSet] = useState<MixupSet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  useEffect(() => {
    let live = true;
    setError(null);
    (async () => {
      const [notes, cards, linked] = await Promise.all([repo.listNotes(), repo.listCards(), repo.listConfusedPairs()]);
      // Studied: a card of the note that isn't suspended has been answered (`studiedNoteIds`).
      const studied = studiedNoteIds(cards);
      if (live) setSet(mixupSet(notes, studied, linked));
    })().catch((e) => { if (live) setError(failureText(e, { what: "Couldn't read your decks.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, loads]);

  const play = useWordAudio(repo);
  const retries = useRetries<string | undefined>();
  const asked = useRef<string[]>([]);
  const [question, setQuestion] = useState<MixupQuestion | undefined>();
  // The language and mode asked in with nothing to ask: until then, no question only means one hasn't been drawn yet.
  const [noneIn, setNoneIn] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const scope = `${language}|${mode}`;

  const ask = (s: MixupSet, current: string | undefined) => {
    // In a sentence and Sort meanings ask their own questions (SentenceMode, SortMode).
    if (mode === 'sentence' || mode === 'sort') return;
    const draw = () => nextMixup(s, mode, language, focus, asked.current, Math.random);
    const id = retries.next(scope, current, draw) ?? draw();
    const q = id ? mixupQuestion(s, mode, id, Math.random) : undefined;
    if (id) asked.current = [...asked.current, id];
    setQuestion(q);
    setNoneIn(q ? null : scope);
    setPicked(undefined);
    if (q && mode === 'ear') void play(q.target.word, language);
  };
  // A new question whenever the words load or the language or mode changes.
  useEffect(() => {
    asked.current = [];
    if (set) ask(set, undefined);
  }, [set, scope]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (noteId: string | null) => {
    if (!question || picked !== undefined) return;
    const right = noteId === question.target.noteId;
    setPicked(noteId);
    if (right) haptic.right();
    else {
      haptic.wrong();
      retries.missed(scope, question.target.noteId, question.target.noteId);
    }
    if (mode !== 'ear') void play(question.target.word, language);
  };
  const next = () => { if (set) ask(set, question?.target.noteId); };

  const owed = focus.filter((id) => !asked.current.includes(id)).length;
  const motion = useRef<CardMotion | null>(null);
  const answered = picked !== undefined;
  const missed = answered && !!question && picked !== question.target.noteId;

  const loading = !error && (!set || (!question && noneIn !== scope));
  let front: React.ReactNode;
  let back: React.ReactNode;
  let footer: React.ReactNode;
  if (question && !loading) {
    front = (
      <View style={{ gap: space.l }}>
        {mode !== 'ear' ? (
          <MeaningPrompt meaning={question.target.meaning ?? ''} partOfSpeech={question.target.partOfSpeech} />
        ) : (
          <ListenPrompt wave answered={answered} label="Play the word again" question="Which did you hear?" onPlay={() => void play(question.target.word, language)} />
        )}
        {owed ? <Help>{`From your last session: ${owed} more ${owed === 1 ? 'word' : 'words'} to go.`}</Help> : null}
      </View>
    );
    back = answered ? (
      <View style={{ gap: space.s, alignItems: 'center' }}>
        {picked === question.target.noteId
          ? <Status tone="good">Right.</Status>
          : <Status tone="bad">{`Incorrect. It's ${question.target.word}.`}</Status>}
        {missed && mode === 'ear' ? <Help>Play each word to compare how they sound.</Help> : null}
        {question.choices.some((w) => w.roman) ? <RomanizationButton /> : null}
      </View>
    ) : undefined;
    footer = (
      <PickFooter answered={answered} onNext={next} giveUp={{ label: "I don't know", onPress: () => choose(null) }}>
        {question.choices.map((w) => (
          <Choice
            key={w.noteId}
            word={w}
            state={picked === undefined ? 'open' : w.noteId === question.target.noteId ? 'right' : w.noteId === picked ? 'wrong' : 'other'}
            onPress={() => choose(w.noteId)}
            onPlay={picked === undefined ? undefined : () => void play(w.word, language)}
          />
        ))}
      </PickFooter>
    );
  } else {
    footer = loading ? (
      <PickSkeleton giveUp="I don't know">
        {[5, 6, 4].map((n, i) => <Choice key={i} word={{ noteId: '', language, word: ghostWords(n, language), meaning: '' }} state="open" onPress={nothing} />)}
      </PickSkeleton>
    ) : <View />;
  }

  const onLanguage = (l: Language) => { setLanguage(l); setOverride((o) => ({ ...o, language: undefined })); };
  const menu = [
    <Stack.Toolbar.Menu key="1" inline title="Tell them apart">
      {MODES.map((m) => {
        // In a sentence and Sort meanings are off in a language with no sets, saying why, as a menu's unavailable action is.
        const off = !similarModeIn(m.value, language);
        return <Stack.Toolbar.MenuAction key={m.value} isOn={m.value === mode} disabled={off} subtitle={off ? `No ${LANGUAGES[language].name} ${m.value === 'sort' ? 'meanings' : 'sentences'} yet` : undefined} onPress={() => { if (m.value !== mode) { setMode(m.value); setOverride((o) => ({ ...o, mode: undefined })); } }}>{m.label}</Stack.Toolbar.MenuAction>;
      })}
    </Stack.Toolbar.Menu>,
  ];

  if (mode === 'sentence') return <SentenceMode tool={tool} repo={repo} language={language} onLanguage={onLanguage} menu={menu} />;
  if (mode === 'sort') return <SortMode tool={tool} repo={repo} language={language} onLanguage={onLanguage} menu={menu} />;

  return (
    <ToolScreen
      tool={tool}
      language={language}
      onLanguage={onLanguage}
      shown={false}
      onRandomize={next}
      onShow={() => choose(null)}
      onMark={() => next()}
      fill
      footer={footer}
      menu={menu}
    >
      {error ? <View style={{ padding: space.l }}><ErrorNote message={error} onRetry={() => setLoads((n) => n + 1)} /></View> : loading ? (
        <CardSkeleton>
          {mode === 'ear'
            ? <ListenPrompt wave label="Play the word again" question="Which did you hear?" onPlay={nothing} />
            : <MeaningPrompt meaning={ghostWords(12)} partOfSpeech="noun" />}
        </CardSkeleton>
      ) : !question ? (
        <View style={{ padding: space.l }}>
          {mode === 'ear' ? (
            <EmptyState icon="ear" title="No sound-alikes" body={`None of the ${LANGUAGES[language].name} words you're studying sound like another one in your deck.`} />
          ) : mode === 'pairs' ? (
            <EmptyState icon="arrow.left.arrow.right" title="No pairs yet" body="When you mix up two words in Review, touch and hold Again and choose Mixed up with another word." />
          ) : (
            <EmptyState icon="eye" title="No look-alikes" body={`None of the ${LANGUAGES[language].name} words you're studying look like another one with a different meaning.`} />
          )}
        </View>
      ) : (
        <PracticeCard
          questionKey={`${question.target.noteId}|${scope}`}
          cardKey={`${question.target.noteId}|${scope}|${String(picked)}`}
          swipe={false}
          motion={motion}
          onMark={() => {}}
          front={front}
          back={back}
        />
      )}
    </ToolScreen>
  );
}

/** The meaning whose word is asked for. */
function MeaningPrompt({ meaning, partOfSpeech }: { meaning: string; partOfSpeech?: string }) {
  const c = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space.m }}>
      <Real><Text style={{ ...type.overline, color: c.textSecondary }}>Which one means</Text></Real>
      <Text selectable maxFontSizeMultiplier={1.5} style={{ ...type.largeTitle, fontSize: meaning.length > 28 ? 28 : 40, fontWeight: '700', color: c.text, textAlign: 'center' }}>{meaning}</Text>
      <View style={{ width: 36, height: 3, borderRadius: 2, backgroundColor: c.accent }} />
      {partOfSpeech ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{partOfSpeech}</Text> : null}
    </View>
  );
}

/** One choice: the word, and once answered its romanization and meaning, marked right or wrong, with a play button. */
function Choice({ word, state, onPress, onPlay }: {
  word: MixupWord;
  state: AnswerState;
  onPress: () => void;
  onPlay?: () => void;
}) {
  const romanShown = useRomanShown();
  const font = useLanguageFont(word.language);
  const wordStyle = { ...(hasThai(word.word) ? { ...thaiTextStyle('large'), fontSize: 26 } : { ...type.title, fontWeight: '400' as const }), ...japaneseFont(word.word, word.language, font) };
  return (
    <AnswerChoice
      state={state}
      onPress={onPress}
      label={word.word}
      labelStyle={wordStyle}
      lang={LANGUAGES[word.language].speech}
      accessibilityLabel={`${word.word}${state === 'open' ? '' : `, ${detail(romanShown ? word : { ...word, roman: undefined })}`}`}
      trail={onPlay ? <PlayButton label={`Play ${word.word}`} onPress={onPlay} /> : undefined}
    >
      {state === 'open' ? null : (
        <>
          {word.roman ? <RomanOnly><ChoiceLine lang={romanLanguage(word.roman, LANGUAGES[word.language].speech)} style={{ ...type.subhead, marginTop: space.xs }}>{word.roman}</ChoiceLine></RomanOnly> : null}
          {word.meaning ? <ChoiceLine strong style={{ ...type.subhead, marginTop: space.xs }}>{word.meaning}</ChoiceLine> : null}
        </>
      )}
    </AnswerChoice>
  );
}
