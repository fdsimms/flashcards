import { useAudioPlayer } from 'expo-audio';
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { Api, GlossLanguage, ReaderText, TextLine } from '../../reader/api';
import { canSteer, checkScore, isRight, steersDifficulty, type CheckPicks, type CheckQuestion } from '../../reader/check';
import { choiceText } from '../../reader/choices';
import { glossInfo } from '../../reader/languages';
import { isSlow, NORMAL_RATE, RATES } from '../../reader/playbackRate';
import { hasSlow } from '../../reader/prefs';
import { prefs, savePrefs } from '../../reader/storage';
import { saidAs } from '../../reader/wordAudio';
import { haptic } from '../haptics';
import { AnswerChoice, answerStateOf, ChoiceLine } from '../AnswerChoice';
import { CardStack } from '../CardPile';
import { Button, Card, Chip, Help, Icon, ProgressBar, Segments, Text } from '../kit';
import { OnPaper } from '../look';
import { Reveal } from '../motion';
import { PlayPill, SoundDot } from '../PlayButton';
import { soundStarted, useSoundingButton, useSoundWait, useTrackedPlayer, type PlaySound } from '../useSoundingButton';
import { useOutputWake } from '../useOutputWake';
import type { ReadTextStyle } from './ReadWord';
import { radius, smooth, space, type, useLook, useTheme, readable } from '../theme';
import { TranslationRow } from '../TranslationRow';
import { PlayCircle } from '../PlayCircle';
import { RoundScore } from '../RoundScore';
import { PickFooter } from '../tools/PracticeCard';

/**
 * The check after reading (reader/check.ts), one question at a time, in place of the reader's end
 * view until it's done or left. Each answer is marked at once, with the line that answers it, and
 * stays until Next. `picks` lives in the reader, so the score is logged with the reading however the
 * screen is left. Nothing here grades a card.
 *
 * It scrolls as a whole, where Practice's quizzes keep their choices at the foot: a choice here can be a sentence, and
 * the line that answers it opens under them. On the card table the question is on a card; a unit's check (UnitCheck)
 * draws the same questions off it.
 */
export function ReaderCheck({ api, text, questions, picks, textStyle, onPick, onPlayWord, doneLabel = 'See how you did', onDone }: {
  api: Api;
  text: ReaderText;
  questions: CheckQuestion[];
  picks: CheckPicks;
  textStyle: ReadTextStyle;
  onPick: (key: string, pick: number | null) => void;
  /** Plays a word: its deck recording, else the phone's voice (useWordAudio). */
  onPlayWord: (word: string, language: GlossLanguage, say?: string) => void;
  /** The last question's button, where something other than the score follows it. */
  doneLabel?: string;
  onDone: () => void;
}) {
  const c = useTheme();
  // The first question not answered yet; a question answered stays shown until Next.
  const [at, setAt] = useState(() => Math.max(0, questions.findIndex((q) => !(q.key in picks))));
  const [english, setEnglish] = useState(prefs().checkEnglish);
  const q = questions[at];
  const answered = q ? q.key in picks : false;
  // The reader's speed (the story page's Slow and Normal), shared through the saved setting.
  const slowOffered = hasSlow(prefs(), text.language);
  const [chosenRate, setRate] = useState(prefs().rate);
  const rate = slowOffered ? chosenRate : NORMAL_RATE;
  const play = useLinePlayer(api, text, rate);
  const listenButton = useSoundingButton();
  const byItself = useSoundWait();

  // A listening question plays its line as it comes up.
  useEffect(() => {
    if (q?.kind === 'listen') byItself.wait(play(q.line));
  }, [q?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!q) return null;
  // The speed is a different recording, so the line starts again at the new one.
  const changeRate = (next: number) => {
    savePrefs({ ...prefs(), rate: next });
    setRate(next);
    byItself.wait(play(q.line, next));
  };
  const toggleEnglish = () => {
    setEnglish(!english);
    savePrefs({ ...prefs(), checkEnglish: !english });
  };
  const choose = (pick: number | null) => {
    if (answered) return;
    if (pick === q.answer) haptic.right();
    else haptic.wrong();
    onPick(q.key, pick);
  };
  const last = at + 1 >= questions.length;
  const line = text.lines[q.line];

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.s, paddingBottom: space.l, gap: space.l }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.s }}>
        <Text accessibilityLabel={`Question ${at + 1} of ${questions.length}`} style={{ ...type.subhead, fontWeight: '600', color: c.text, fontVariant: ['tabular-nums'] }}>{`${at + 1} of ${questions.length}`}</Text>
        <ProgressBar value={at / questions.length} label="Progress through this check" style={{ flex: 1 }} />
      </View>
      <Reveal key={q.key} rise={10} style={{ gap: space.l }}>
        <QuestionCard>
          {q.kind === 'text' ? <TextQuestion q={q} textStyle={textStyle} english={english} answered={answered} onEnglish={toggleEnglish} />
            : q.kind === 'word' ? <WordQuestion q={q} line={line} language={text.language} textStyle={textStyle} onPlayWord={onPlayWord} />
              : <ListenQuestion rate={rate} slowOffered={slowOffered} onRate={changeRate} playing={listenButton.playing} loading={byItself.loading || listenButton.loading} onPlay={() => listenButton.tap(() => play(q.line))} />}
        </QuestionCard>
        <PickFooter
          answered={answered}
          next={last ? doneLabel : 'Next'}
          onNext={() => (last ? onDone() : setAt(at + 1))}
          giveUp={{ label: "I don't know", onPress: () => choose(null) }}
        >
          {q.choices.map((choice, i) => {
            const state = answerStateOf(answered, i === q.answer, picks[q.key] === i);
            if (typeof choice === 'string') return <AnswerChoice key={i} state={state} label={choice} onPress={() => choose(i)} />;
            return (
              <AnswerChoice key={i} state={state} onPress={() => choose(i)} accessibilityLabel={`${choice.text}. ${choice.english}`}>
                <SentenceChoice text={choice.text} english={english || answered ? choice.english : null} textStyle={textStyle} />
              </AnswerChoice>
            );
          })}
          {answered && line ? (
            <Reveal rise={6}><Evidence line={line} index={q.line} word={q.kind === 'word' ? q.word : null} textStyle={textStyle} onPlay={line.audio ? () => play(q.line) : null} /></Reveal>
          ) : null}
        </PickFooter>
      </Reveal>
    </ScrollView>
  );
}

/** What a question is on: the top card of a pile on the table, and a card off it. */
function QuestionCard({ children }: { children: React.ReactNode }) {
  return useLook() === 'table' ? <CardStack wide>{children}</CardStack> : <Card>{children}</Card>;
}

type Asked<K extends CheckQuestion['kind']> = Extract<CheckQuestion, { kind: K }>;

/** A question on the text in its own language, its English behind the button until it's answered. */
function TextQuestion({ q, textStyle, english, answered, onEnglish }: { q: Asked<'text'>; textStyle: ReadTextStyle; english: boolean; answered: boolean; onEnglish: () => void }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
        <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary, flexShrink: 1 }}>About the text</Text>
        <Chip label="English" selected={english} onPress={onEnglish} />
      </View>
      <Text selectable style={{ fontSize: textStyle.fontSize * 1.25, lineHeight: textStyle.lineHeight * 1.25, ...textStyle.font.strong, color: c.text }}>
        {q.question}
      </Text>
      {english || answered ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{q.english}</Text> : null}
    </View>
  );
}

/** A line to hear, as often as it takes. */
function ListenQuestion({ rate, slowOffered, onRate, playing, loading, onPlay }: { rate: number; slowOffered: boolean; onRate: (rate: number) => void; playing: boolean; loading: boolean; onPlay: () => void }) {
  const c = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space.m }}>
      <Text style={{ ...type.headline, color: c.text, textAlign: 'center' }}>Which line did you hear?</Text>
      <PlayCircle playing={playing} loading={loading} onPress={onPlay} accessibilityLabel={playing ? 'Pause' : 'Play the line again'} />
      {slowOffered ? (
        <Segments
          style={{ alignSelf: 'stretch', marginTop: space.xs }}
          options={RATES.map((r) => ({ value: r, label: isSlow(r) ? 'Slow' : 'Normal', accessibilityLabel: isSlow(r) ? 'Slow speed' : 'Normal speed' }))}
          value={rate}
          onChange={onRate}
        />
      ) : null}
      <Help>Play it as often as you like.</Help>
    </View>
  );
}

/** A word from the text, in the line it was read in. */
function WordQuestion({ q, line, language, textStyle, onPlayWord }: { q: Asked<'word'>; line: TextLine | undefined; language: GlossLanguage; textStyle: ReadTextStyle; onPlayWord: (word: string, language: GlossLanguage, say?: string) => void }) {
  const c = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space.xs }}>
      <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary }}>What does this mean here?</Text>
      <Text selectable style={{ fontSize: textStyle.fontSize * 1.4, lineHeight: textStyle.lineHeight * 1.4, ...textStyle.font.strong, color: c.text, textAlign: 'center' }}>
        {q.word}
      </Text>
      {line ? <LineWords line={line} word={q.word} textStyle={textStyle} centered /> : null}
      <View style={{ marginTop: space.s }}>
        <PlayPill
          label={`Play ${q.word}`}
          onPlay={() => onPlayWord(q.word, language, saidAs(language, q.word, line?.words.find((w) => w.text === q.word)?.translit))}
          speech={glossInfo(language).speech}
        />
      </View>
    </View>
  );
}

/** A choice in the text's language. Its English shares its line, so four answers fit above the evidence and Next; under a long one it drops below. */
function SentenceChoice({ text, english, textStyle }: { text: string; english: string | null; textStyle: ReadTextStyle }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: space.m }}>
      <Text style={{ fontSize: textStyle.fontSize, lineHeight: textStyle.lineHeight, ...textStyle.font.strong, color: c.text }}>{text}</Text>
      {english ? <ChoiceLine style={{ marginLeft: 'auto', textAlign: 'right' }}>{english}</ChoiceLine> : null}
    </View>
  );
}

/** Plays one of the text's lines at `rate` (the reader's speed unless one is given), on a player of its own. Settles once it's heard, for the play button's spinner. */
export function useLinePlayer(api: Api, text: ReaderText, rate: number) {
  const player = useAudioPlayer(null, { keepAudioSessionActive: true });
  useTrackedPlayer(player);
  // Bluetooth headphones that have been quiet lose the start of the next sound (useOutputWake). Only the latest tap plays.
  const wake = useOutputWake();
  const latest = useRef(0);
  return async (line: number, at = rate) => {
    if (!text.lines[line]?.audio) return;
    const mine = ++latest.current;
    await wake();
    if (mine !== latest.current) return;
    player.replace(api.audioSource(text.id, line, at));
    player.play();
    await soundStarted(player);
  };
}

/** A line's words, with `word` drawn in the accent. */
function LineWords({ line, word, textStyle, centered }: { line: TextLine; word: string | null; textStyle: ReadTextStyle; centered?: boolean }) {
  const c = useTheme();
  const fold = (s: string) => s.toLocaleLowerCase();
  return (
    <Text selectable style={{ fontSize: textStyle.fontSize, lineHeight: textStyle.lineHeight, fontFamily: textStyle.font.fontFamily, color: c.text, textAlign: centered ? 'center' : 'left' }}>
      {line.words.map((w, i) => (
        <Text key={i} style={word && fold(w.text) === fold(word) ? { color: c.accent, fontWeight: '600' } : undefined}>{w.text}</Text>
      ))}
    </Text>
  );
}

/** The line that answers a question, shown once it's answered: its words, its English and its audio. */
export function Evidence(props: { line: TextLine; index: number; word: string | null; textStyle: ReadTextStyle; onPlay: PlaySound | null }) {
  return useLook() === 'table' ? <OnPaper><EvidenceBox {...props} /></OnPaper> : <EvidenceBox {...props} />;
}

function EvidenceBox({ line, index, word, textStyle, onPlay }: React.ComponentProps<typeof Evidence>) {
  const c = useTheme();
  return (
    <View style={{ backgroundColor: c.cards?.face ?? c.fill, borderRadius: radius.m, ...smooth, padding: space.m, gap: space.xs }}>
      <Text style={{ ...type.overline, color: c.textSecondary }}>{`From line ${index + 1}`}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.m }}>
        <View style={{ flex: 1, gap: space.xs }}>
          <LineWords line={line} word={word} textStyle={textStyle} />
          <TranslationRow><Text style={{ ...type.footnote, color: c.textSecondary }}>{line.english}</Text></TranslationRow>
        </View>
        {onPlay ? (
          <SoundDot speaker label={`Play line ${index + 1}`} onPlay={onPlay} />
        ) : null}
      </View>
    </View>
  );
}

/**
 * What's on the check's card in the end view: an offer to start it, then once it's been taken, how it went,
 * with each miss's right answer. Shown only when the text has something to ask about.
 */
export function CheckCard({ text, questions, picks, onStart }: {
  text: ReaderText;
  questions: CheckQuestion[];
  picks: CheckPicks | null;
  onStart: () => void;
}) {
  const c = useTheme();
  const listening = questions.filter((q) => q.kind === 'listen').length;
  // A text to listen to first is easier than the reading level on purpose, so it says nothing about it.
  const effect = text.reason === 'ear' || !canSteer(questions)
    ? ''
    : questions.every(steersDifficulty)
      ? ' Low scores on this text and your last one make new texts a level easier, and high scores a level harder (Settings, Text difficulty).'
      : ' Low scores on this text and your last one make new texts a level easier, and high scores a level harder (Settings, Text difficulty). Questions on words don\'t count toward it.';
  if (!picks) {
    return (
      <View style={{ gap: space.s }}>
        <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text }}>Check what you understood</Text>
        <Help>
          {`${questions.length} ${questions.length === 1 ? 'question' : 'questions'} on this text${listening ? `, ${listening === 1 ? 'one' : listening} by ear` : ''}.${effect}`}
        </Help>
        <Button label="Start" onPress={onStart} style={{ marginTop: space.s }} />
      </View>
    );
  }
  const { right, asked } = checkScore(questions, picks);
  const unanswered = questions.length - asked;
  return (
    <View style={{ gap: space.s }}>
      <View style={{ paddingVertical: space.xs }}>
        <RoundScore right={right} asked={asked} what="right on this text" />
      </View>
      {questions.filter((q) => q.key in picks).map((q) => {
        const ok = isRight(q, picks);
        const pick = picks[q.key];
        return (
          <View key={q.key} accessible style={{ flexDirection: 'row', gap: space.s, paddingVertical: space.xs }}>
            <Icon name={ok ? 'checkmark.circle.fill' : 'xmark.circle.fill'} size={18} color={ok ? c.good : c.danger} />
            <View style={{ flex: 1, gap: space.xs }}>
              <Text style={{ ...type.callout, color: c.text }}>{summary(q, text)}</Text>
              {ok ? null : (
                <Text style={{ ...type.footnote, color: c.textSecondary }}>
                  {`${answerText(q, q.answer)}. ${pick === null || pick === undefined ? 'You chose not to answer.' : `You chose: ${answerText(q, pick)}.`}`}
                </Text>
              )}
            </View>
          </View>
        );
      })}
      {unanswered > 0 ? <Help>{`${unanswered} skipped, so ${unanswered === 1 ? "it doesn't" : "they don't"} count.`}</Help> : null}
    </View>
  );
}

function summary(q: CheckQuestion, text: ReaderText): string {
  if (q.kind === 'text') return q.english;
  if (q.kind === 'word') return `What "${q.word}" means`;
  const line = text.lines[q.line];
  return line ? `Listening: ${choiceText(line)}` : 'Listening';
}

function answerText(q: CheckQuestion, i: number): string {
  const choice = q.choices[i];
  return typeof choice === 'string' ? choice : `${choice.text} (${choice.english})`;
}
