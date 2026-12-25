import { useAudioPlayer } from 'expo-audio';
import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { failureText } from '../../core/failure';
import type { Api, CharacterAsks, Language, ReaderText, SituationFeedback } from '../../reader/api';
import { answerIndex, asksConversation, askTurn, tidyAnswer } from '../../reader/characterAsks';
import { keptLine } from '../../reader/corrections';
import { keepTrying, TRYING_AGAIN } from '../../reader/keepTrying';
import { LANGUAGES } from '../../reader/languages';
import { isSlow, NORMAL_RATE, SLOW_RATE } from '../../reader/playbackRate';
import { speedFor } from '../../reader/prefs';
import { prefs } from '../../reader/storage';
import { useApp } from '../AppContext';
import { haptic } from '../haptics';
import { Button, ErrorNote, Screen, Text, TextButton } from '../kit';
import { LISTENING_MODE } from '../listeningAudio';
import { MakingBody } from '../MakingCard';
import { mistakesFound } from '../mistakesFound';
import { Reveal } from '../motion';
import { RoundScore } from '../RoundScore';
import { sheetFooter, SheetScroll } from '../SheetScroll';
import { ListeningNote, SpeakButton } from '../SpeakButton';
import { loadParticle } from '../speakerPref';
import { footerGap, hairline, readable, space, type, usePaper, useTheme } from '../theme';
import { LineBox } from '../tools/LineBox';
import { SituationLineResult } from '../tools/SituationLineResult';
import { MyLine, TheirLine } from '../tools/SituationParts';
import { useCorrectedVoice } from '../tools/useCorrectedVoice';
import { keyboardPadding } from '../useKeyboardInset';
import { useKeyboardScroll } from '../useKeyboardScroll';
import { useOutputWake } from '../useOutputWake';
import { usePhoneSpeech } from '../usePhoneSpeech';
import { soundStarted, useSoundWait, useTrackedPlayer } from '../useSoundingButton';
import { useSpokenAnswer } from '../useSpokenAnswer';
import { ReaderPage } from './ReaderPage';
import type { ReadTextStyle } from './ReadWord';

/**
 * What a character asks the learner once a course unit's text is read (reader/characterAsks.ts), then how it went: two
 * questions, each answered aloud or typed, and Claude's check of both answers, drawn as Situations draws its own. A tap on
 * an answer goes back to say it again before they're checked. Not now leaves nothing waiting. Nothing here grades a card,
 * and it isn't the unit check's Speaking. The time spent here is in the reading's own, so it isn't sent as speaking time too.
 */
export function ReaderAsks({ api, text, asks, language, textStyle, onSkip, onDone, leaving }: {
  api: Api;
  text: ReaderText;
  asks: CharacterAsks;
  language: Language;
  textStyle: ReadTextStyle;
  /** Not now: on to the end of the text. */
  onSkip: () => void;
  /** Done, once they've been checked. */
  onDone: () => void;
  /** The reading is being logged on the way out. */
  leaving: boolean;
}) {
  const table = useTheme();
  const paper = usePaper();
  const insets = useSafeAreaInsets();
  const { repo } = useApp();
  const info = LANGUAGES[language];
  const look = { fontSize: textStyle.fontSize, lineHeight: textStyle.lineHeight, fontFamily: textStyle.font.fontFamily };
  const [answers, setAnswers] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const [checking, setChecking] = useState(false);
  // The server isn't answering, and the request is being made again (keepTrying).
  const [retrying, setRetrying] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<SituationFeedback | null>(null);
  // Goes through the questions, so Say it again plays the first one again.
  const [round, setRound] = useState(0);
  const counted = useRef(false);
  const asking = useRef(0);
  const saying = useRef(0);
  const player = useAudioPlayer(null, { keepAudioSessionActive: true });
  useTrackedPlayer(player);
  const wake = useOutputWake();
  const phone = usePhoneSpeech(repo);
  const correctedVoice = useCorrectedVoice({ repo, readerApi: api, language });
  const { scrollProps, bottomPadding: keyboard } = useKeyboardScroll();
  const at = answers.length;
  const answered = at >= asks.lines.length;

  const hush = () => { saying.current++; player.pause(); phone.stop(); };
  useEffect(() => () => { asking.current++; saying.current++; phone.stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A question aloud, in the voice the character has in the text, or the phone's when it wasn't recorded. Settles once
  // it's heard, for the play button's spinner.
  const say = async (i: number) => {
    hush();
    const mine = saying.current;
    const { line, text: words, audio } = asks.lines[i];
    const slow = isSlow(speedFor(prefs(), language));
    if (!audio) return phone.sayLine(words, info.speech, slow);
    // Bluetooth headphones that have been quiet lose the start of the next sound (useOutputWake).
    await wake();
    if (saying.current !== mine) return;
    player.replace(api.audioSource(text.id, line, slow ? SLOW_RATE : NORMAL_RATE));
    player.play();
    await soundStarted(player);
  };
  const byItself = useSoundWait();
  useEffect(() => {
    if (!answered) byItself.wait(say(at));
    setTimeout(() => scrollProps.ref.current?.scrollToEnd({ animated: true }), 50);
  }, [at, round]); // eslint-disable-line react-hooks/exhaustive-deps -- as each question comes up

  const answer = (said: string) => {
    const line = tidyAnswer(said);
    if (!line) return;
    hush();
    setDraft('');
    // Only to the question it was said to: a second tap on Send finds it answered.
    setAnswers((prev) => (prev.length === at ? [...prev, line] : prev));
  };
  const spoken = useSpokenAnswer(info.speech, {
    onBeforeListen: () => { hush(); setDraft(''); },
    onHeard: setDraft,
    onSaid: answer,
    // The reader's own, which it closes with.
    mode: LISTENING_MODE,
  });
  const goBack = (i: number) => {
    if (checking) return;
    spoken.cancel();
    setDraft('');
    setProblem(null);
    setAnswers((prev) => prev.slice(0, i));
  };

  const check = async () => {
    if (checking) return;
    const mine = ++asking.current;
    hush();
    Keyboard.dismiss();
    setChecking(true);
    setProblem(null);
    try {
      const said = asksConversation(language, asks, answers, await loadParticle());
      const got = await keepTrying(() => api.situationFeedback(said), { wanted: () => asking.current === mine, onWait: () => setRetrying(true) });
      if (asking.current !== mine) return;
      if (!counted.current) {
        counted.current = true;
        mistakesFound(api, language, got.lines.map((l) => l.mistake));
      }
      setFeedback(got);
    } catch (e) {
      if (asking.current === mine) setProblem(failureText(e, { what: "Couldn't get feedback on your lines.", next: 'Try again.' }));
    } finally {
      if (asking.current === mine) { setChecking(false); setRetrying(false); }
    }
  };
  const sayAgain = () => {
    correctedVoice.claim(() => undefined);
    setFeedback(null);
    setAnswers([]);
    setRound((n) => n + 1);
  };

  // ==== How it went ====
  if (feedback) {
    const said = new Map(answers.map((a, i) => [answerIndex(i), a]));
    return (
      <Screen
        title="How it went"
        largeTitle={false}
        {...sheetFooter(paper, (
          <View style={{ gap: footerGap(paper) }}>
            <Button label="Done" onPress={onDone} busy={leaving} />
            <Button variant="secondary" label="Say it again" onPress={sayAgain} disabled={leaving} />
          </View>
        ))}
      >
        <SheetScroll gap={space.l}>
          {feedback.lines.length ? <RoundScore right={feedback.lines.filter((l) => l.verdict === 'right').length} asked={feedback.lines.length} what="lines right" /> : null}
          {feedback.lines.map((line, i) => (
            <View key={line.index} style={{ gap: space.xs, borderTopWidth: i ? hairline : 0, borderTopColor: paper.border, paddingTop: i ? space.m : 0 }}>
              <SituationLineResult line={line} own={said.get(line.index) ?? ''} language={language} look={look} lang={info.speech} voice={correctedVoice} takeOf={() => undefined} />
            </View>
          ))}
          {feedback.kept ? <Text style={{ ...type.footnote, color: paper.textSecondary }}>{keptLine(feedback.kept)}</Text> : null}
        </SheetScroll>
      </Screen>
    );
  }

  // ==== The questions ====
  const byVoice = spoken.available && !typing;
  const notNow = <TextButton label="Not now" onPress={onSkip} disabled={checking} />;
  const footer = answered ? (
    <View style={{ gap: footerGap(table) }}>
      <Button label="See how you did" onPress={() => void check()} busy={checking} />
      <View style={{ alignItems: 'center' }}>{notNow}</View>
    </View>
  ) : byVoice ? (
    <View style={{ alignItems: 'center', gap: space.xl, paddingTop: space.l }}>
      {draft ? <Text accessibilityLanguage={info.speech} style={{ ...look, color: table.text, textAlign: 'center' }}>{draft}</Text> : null}
      <SpeakButton spoken={spoken} size="hero" />
      {spoken.listening || spoken.problem ? <ListeningNote spoken={spoken} language={info.name} /> : <Text style={{ ...type.footnote, color: table.textSecondary }}>Say it</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.m }}>
        <TextButton label="Type instead" icon="keyboard" onPress={() => { spoken.cancel(); setTyping(true); }} />
        {notNow}
      </View>
    </View>
  ) : (
    <View style={{ gap: space.s }}>
      <LineBox
        value={draft}
        onChange={setDraft}
        canSend={!!draft.trim()}
        onSend={() => { haptic.tap(); answer(draft); }}
        placeholder={`Your answer, in ${info.name}`}
        speech={info.speech}
        autoFocus={typing}
        onSpeak={spoken.available ? () => { haptic.select(); setDraft(''); setTyping(false); } : undefined}
      />
      <View style={{ alignItems: 'center' }}>{notNow}</View>
    </View>
  );
  return (
    <View style={{ flex: 1, paddingBottom: keyboardPadding(keyboard, insets.bottom) }}>
      <Screen largeTitle={false} footer={footer}>
        <ReaderPage>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingVertical: space.xl, gap: space.m }} {...scrollProps}>
            <View style={{ gap: 2 }}>
              <Text style={{ ...type.footnote, fontWeight: '600', color: paper.textSecondary, fontVariant: ['tabular-nums'] }}>{`Question ${Math.min(at + 1, asks.lines.length)} of ${asks.lines.length}`}</Text>
              <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: paper.text }}>{asks.place}</Text>
            </View>
            {asks.lines.slice(0, at + 1).map((q, i) => (
              <Reveal key={`${round}:${q.line}`} rise={10} style={{ gap: space.m }}>
                <TheirLine
                  turn={askTurn(asks, i)}
                  name={asks.name}
                  look={look}
                  lang={info.speech}
                  heardOnly={false}
                  withEnglish
                  loading={byItself.loading && i === at}
                  onPlay={() => say(i)}
                  lookup={(word, english) => api.wordMeaning(language, word, english)}
                />
                {answers[i] === undefined ? null : <MyLine text={answers[i]} look={look} lang={info.speech} onPress={() => goBack(i)} />}
              </Reveal>
            ))}
            {checking ? <View style={{ paddingVertical: space.l }}><MakingBody title="Getting feedback" detail={retrying ? TRYING_AGAIN : 'Going through your lines and picking out what to fix.'} /></View> : null}
            {problem ? <ErrorNote message={problem} onRetry={check} /> : null}
          </ScrollView>
        </ReaderPage>
      </Screen>
    </View>
  );
}
