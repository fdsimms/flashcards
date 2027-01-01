import { usePreventRemove } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NoteStore } from '../../anki/noteService';
import { typeItAnswers } from '../../core/activeRecall';
import { cardParts } from '../../core/cardParts';
import { isOmnilanguage, renderCard } from '../../core/cards';
import { cramLanguageOf, cramNotes, isLineRoundId, lastMissed, lineOfRoundId, meaningOf, practiceWords, withRound, type PracticeLine } from '../../core/cram';
import { cardsByNote, lineWordIndex, standingOf, wordsOfLine } from '../../core/cramLines';
import { otherWays } from '../../core/cramFrames';
import { isPhraseRoundId } from '../../core/cramPhrases';
import { answerWord, currentWord, isRoundDone, partialRecord, roundRecord, roundStrip, startRound, type RoundState } from '../../core/cramRound';
import { failureText } from '../../core/failure';
import { headword } from '../../core/forms';
import { readerLanguageOf } from '../../core/leechHint';
import { missedCardText } from '../../core/missedCard';
import { DEFAULT_THAI_TEXT_SIZE, type ThaiTextSize } from '../../core/script';
import { wantedLinesOf } from '../../core/keptIndex';
import { compareTypedAnswer } from '../../core/typedCompare';
import type { Card, Note, NoteType } from '../../core/types';
import { languageName } from '../../core/voices';
import { LANGUAGES } from '../../reader/languages';
import { useRecordedVoice } from '../useRecordedVoice';
import { AspectPartnerTyped } from '../AspectCheck';
import { AspectChip } from '../AspectChip';
import { Side } from '../CardSide';
import { CardBack } from '../CardBack';
import { AnswerCheck } from '../AnswerCheck';
import { ghostWords, nothing } from '../../core/ghost';
import { Ghost } from '../Ghost';
import { haptic } from '../haptics';
import { Button, ErrorNote, Field, Help, Screen, Text } from '../kit';
import { useKeyboardHold } from '../useKeyboardHold';
import { AlsoSaid, PlayButton } from '../tools/ToolScreen';
import { RoundProgress } from '../RoundProgress';
import { ListeningNote, SpeakButton } from '../SpeakButton';
import { hairline, readable, space, type, usePaper, useTheme } from '../theme';
import { TypedDiff } from '../TypedDiff';
import { saveCram, useCollection, useCramClock, useCrams } from '../useCrams';
import { useSpokenAnswer } from '../useSpokenAnswer';
import { useCardUp } from '../useCardUp';
import { useCardGlossing } from '../useCardGlossing';
import { useCardGlosses } from '../useCardGlosses';
import { useWordAudio } from '../useWordAudio';
import { keyboardPadding, useKeyboardInset } from '../useKeyboardInset';
import type { CardMotion } from '../SwipeCard';
import { CardSkeleton } from '../tools/CardSkeleton';
import { FootButton, MarkButtons, PracticeCard, useSwipeSetting } from '../tools/PracticeCard';
import { RoundCard, RoundSection } from '../tools/RoundResults';
import { useHeaderInset } from '../useHeaderInset';
import { LineWordRow } from './LineWords';
import { useApp } from '../AppContext';
import { RomanizationButton, RomanizationProvider, RomanOnly } from '../Romanization';

/** How many a round is drawn as having until its words are read. */
const USUAL_ROUND = 10;

/** Whether a round id is a line's (a talking point's, or a phrase's), not a note's. */
const isLineId = (id: string) => isLineRoundId(id) || isPhraseRoundId(id);

/**
 * Practicing a cram (src/core/cramRound.ts), any time, what isn't ready yet (`practiceWords`). A cram
 * with talking points goes by its lines (`cramLines`): a line to say, a question to ask or a phrase has
 * its English shown and the line said or typed, then shown beside what was said (`compareTypedAnswer`);
 * an answer has the other person's question played in the language and the learner's own answer
 * given, then the one prepared shown, with no comparison, since any answer that fits is right. Either
 * way the line's words not known yet are listed under it (`wordsOfLine`). A cram without talking points
 * goes by its words (each word's meaning asked and the word answered, typed or spoken where the card is
 * a word, Omnilanguage) and its phrases. Missed it brings an item back a few later, Got it takes it out. Practice, never a rating: nothing here answers a card or changes its schedule
 * (tests/core/cramRound.test.ts), and the pass is kept in the cram only once every word is got.
 * Leaving before that asks first.
 */
export function CramRound({ repo, id, onDone }: { repo: NoteStore; id: string; onDone: () => void }) {
  const c = usePaper();
  // The card isn't in a ScrollView, so nothing else moves it below the header.
  const header = useHeaderInset();
  // The keyboard's height pads the whole screen, so the field and Show answer in the footer stay above it.
  const keyboard = useKeyboardInset(undefined, false);
  const insets = useSafeAreaInsets();
  const swipeOn = useSwipeSetting(repo);
  const motion = useRef<CardMotion | null>(null);
  const { crams } = useCrams(repo);
  const collection = useCollection(repo);
  const clock = useCramClock(repo);
  const cram = crams.find((x) => x.id === id);
  const [round, setRound] = useState<RoundState | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [typed, setTyped] = useState('');
  const [spokenIn, setSpokenIn] = useState(false);
  const [saved, setSaved] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [noteTypes, setNoteTypes] = useState<Map<string, NoteType>>(new Map());
  const [thaiSize, setThaiSize] = useState<ThaiTextSize>(DEFAULT_THAI_TEXT_SIZE);
  const playWord = useWordAudio(repo);
  // The back's example sentence, its words tapped for their meanings as in Review, while Read & Listen is signed in.
  const glossing = useCardGlossing(repo);
  const voice = useRecordedVoice(repo);
  const answered = useRef(0);
  // Counts answers, so the screen resets for the next showing even when it is the same word again
  // (Missed it on the last word left puts that word straight back).
  const [turn, setTurn] = useState(0);
  // Settings, Show romanization and translation: whether a card here shows them without a tap, as in Review.
  const app = useApp();
  const [showHints, setShowHints] = useState(false);

  useEffect(() => {
    repo.listNoteTypes().then(setNoteTypes, () => undefined);
    repo.thaiTextSize().then(setThaiSize, () => undefined);
  }, [repo]);
  useEffect(() => { app.repo.showCardHints().then(setShowHints, () => undefined); }, [app.repo]);
  // The round is made once, from the words as they are when it opens.
  useEffect(() => {
    if (round || !cram || !collection.loaded) return;
    setRound(startRound(practiceWords(cram, cramNotes(cram, collection.notes).map((n) => n.id), clock), lastMissed(cram)));
  }, [cram, collection.loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = useMemo(() => new Map(collection.notes.map((n) => [n.id, n])), [collection.notes]);
  const wanted = useMemo(() => wantedLinesOf(collection.notes), [collection.notes]);
  const noteId = round ? currentWord(round) : undefined;
  useCardUp(!!noteId);
  const onLine = !!noteId && isLineId(noteId);
  const line = noteId && cram && onLine ? lineOfRoundId(cram, noteId) : undefined;
  const note = noteId && !onLine ? byId.get(noteId) : undefined;
  const cramLanguage = cram && collection.loaded ? cramLanguageOf(cram, collection.notes) : undefined;
  const lineSpeech = cramLanguage ? LANGUAGES[cramLanguage].speech : undefined;
  // The words of the line showing that aren't known yet, listed under it once it's shown.
  const wordIndex = useMemo(() => (cramLanguage ? lineWordIndex(collection.notes, cramLanguage) : []), [collection.notes, cramLanguage]);
  const noteCards = useMemo(() => cardsByNote(collection.cards), [collection.cards]);
  const lineWords = useMemo(
    () => (line ? wordsOfLine(line.text, wordIndex).map((n) => standingOf(n, noteCards.get(n.id) ?? [])).filter((w) => w.standing !== 'known') : []),
    [line, wordIndex, noteCards],
  );
  // A frame sentence's other ways are as right as the one shown.
  const also = useMemo(
    () => (line && cram && cramLanguage ? otherWays(cramLanguage, cram.phrases ?? [], line.id, cramNotes(cram, collection.notes)) : []),
    [line?.id, cram, cramLanguage, collection.notes],
  );
  // The line is heard as it's shown, so it's recorded while it's being recalled.
  useEffect(() => { if (line) voice.prepare(line.text, lineSpeech); }, [line?.text, lineSpeech]); // eslint-disable-line react-hooks/exhaustive-deps
  const [questionEnglish, setQuestionEnglish] = useState(false);
  const omni = !!note && isOmnilanguage(note);
  // Meaning asked, word answered: the note's reverse card, whether or not it has one.
  const reverse = { kind: 'reverse' } as Card;
  // The cards a round shows, for useCardGlosses to ask about their sentences (a word's home deck is its note's).
  const roundCards = useMemo(() => (round?.noteIds ?? []).filter((id) => byId.has(id)).map((id) => ({ noteId: id, kind: 'reverse' }) as Card), [round?.noteIds, byId]);
  const glossFor = useCardGlosses(glossing, roundCards, byId);
  const rendered = note && omni ? renderCard(note, 'reverse', wanted.get(note.id)) : undefined;
  const plain = note && !omni ? missedCardText(note, noteTypes.get(note.model), 't0') : undefined;
  const answers = line ? [line.text, ...also.map((p) => p.text)] : note && omni ? typeItAnswers(note, reverse) : [];
  const language = note ? readerLanguageOf(note) : undefined;
  const speechLang = line ? lineSpeech : rendered?.speechLang;
  const typeable = omni || (!!line && !!lineSpeech);
  // The keyboard stays up while an answer is marked, for the next word (useKeyboardHold.tsx).
  const keyboardHold = useKeyboardHold(speechLang);
  useEffect(() => { if (!revealed && !typeable && (note || line)) keyboardHold.release(); }, [revealed, typeable, noteId]); // eslint-disable-line react-hooks/exhaustive-deps

  const spoken = useSpokenAnswer(speechLang, {
    expected: answers,
    onBeforeListen: () => Keyboard.dismiss(),
    onHeard: (text) => { setSpokenIn(true); setTyped(text); },
  });
  useEffect(() => { spoken.cancel(); setTyped(''); setSpokenIn(false); setRevealed(false); setQuestionEnglish(false); }, [noteId, turn]); // eslint-disable-line react-hooks/exhaustive-deps

  // A cram with no words has no round to do, and none is kept.
  const empty = !!round && round.noteIds.length === 0;
  const done = !!round && !empty && isRoundDone(round);
  // Leaving partway keeps what was answered (`partialRecord`), so a few minutes still count; only a
  // failed save holds the screen, to say so.
  const leaving = useRef(false);
  usePreventRemove(!!round && !done && answered.current > 0, ({ repeat }) => {
    const part = round && cram ? partialRecord(round, new Date()) : undefined;
    if (!part || !cram || leaving.current) { repeat(); return; }
    leaving.current = true;
    saveCram(repo, withRound(cram, part)).then(repeat, (e) => {
      leaving.current = false;
      Alert.alert("Couldn't save your answers", failureText(e, { next: 'Stay and try again, or leave without them.' }), [
        { text: 'Stay', style: 'cancel' },
        { text: 'Leave', style: 'destructive', onPress: repeat },
      ]);
    });
  });

  // Kept once every word is got.
  useEffect(() => {
    if (!done || saved || !cram || !round) return;
    setSaved(true);
    // On a failure `saved` stays set, so it isn't tried again until Try again clears it.
    saveCram(repo, withRound(cram, roundRecord(round, new Date()))).catch((e) => {
      setProblem(failureText(e, { what: "Couldn't save the round.", next: 'Try again.' }));
    });
  }, [done, saved]); // eslint-disable-line react-hooks/exhaustive-deps

  const reveal = () => {
    haptic.tap();
    if (!keyboardHold.hold()) Keyboard.dismiss();
    spoken.cancel();
    setRevealed(true);
    if (note && language) playWord(headword(note), language).catch(() => undefined);
    if (line && lineSpeech) void voice.say(line.text, lineSpeech);
  };
  const playQuestion = () => {
    if (!line?.question || !lineSpeech) return;
    haptic.tap();
    void voice.say(line.question.text, lineSpeech);
  };
  const mark = (got: boolean) => {
    if (!round) return;
    haptic.answer();
    answered.current++;
    setTurn(answered.current);
    setRound(answerWord(round, got));
  };

  if (!cram || !round) {
    return (
      <View style={{ flex: 1 }}>
      <Screen
        title="Practice"
        largeTitle={false}
        footer={(
          <Ghost quiet style={{ gap: space.m }}>
            <Field compact label="Type it" value="" onChangeText={nothing} />
            <FootButton label="Show answer" onPress={reveal} />
          </Ghost>
        )}
      >
        <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
          <CardSkeleton total={USUAL_ROUND}>
            <View style={{ alignItems: 'center', gap: space.m, width: '100%' }}>
              <Text style={{ ...type.headline, textAlign: 'center' }}>{ghostWords(17)}</Text>
              <Text style={{ ...type.heroLong, textAlign: 'center' }}>{ghostWords(34)}</Text>
            </View>
          </CardSkeleton>
        </View>
      </Screen>
      </View>
    );
  }
  if (empty) {
    return (
      <Screen title="Practice" largeTitle={false} footer={<FootButton label="Done" onPress={onDone} />}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>
          <Help>{`"${cram.name}" has nothing to practice yet. Add a talking point or some words from its page, then practice them.`}</Help>
        </ScrollView>
      </Screen>
    );
  }
  const total = round.noteIds.length;

  if (done) {
    const missedNotes = round.missed.map((id) => byId.get(id)).filter((x): x is Note => !!x);
    const missedLines = round.missed.filter(isLineId).flatMap((id) => lineOfRoundId(cram, id) ?? []);
    const missedCount = missedNotes.length + missedLines.length;
    const again = () => {
      haptic.tap();
      answered.current = 0;
      setTurn(0);
      setSaved(false);
      setProblem(undefined);
      setRound(startRound(round.noteIds, new Set(round.missed)));
    };
    return (
      <Screen
        title="Practice"
        largeTitle={false}
        footer={(
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <FootButton variant="secondary" label="Another round" style={{ flex: 1 }} onPress={again} />
            <FootButton label="Done" style={{ flex: 1 }} onPress={onDone} />
          </View>
        )}
      >
        <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
          <RoundCard right={total - round.missed.length} asked={total} what="right the first time">
            {missedCount ? (
              <RoundSection title="To go over" gap={space.s}>
                <View>
                  {missedNotes.map((n, i) => {
                    const word = headword(n);
                    const lang = readerLanguageOf(n);
                    return (
                      <MissedRow
                        key={n.id}
                        first={i === 0}
                        text={word}
                        under={meaningOf(n)}
                        speech={lang ? LANGUAGES[lang].speech : undefined}
                        onPlay={lang ? () => { playWord(word, lang).catch(() => undefined); } : undefined}
                      />
                    );
                  })}
                  {missedLines.map((l, i) => (
                    <MissedRow
                      key={l.id}
                      first={!missedNotes.length && i === 0}
                      text={l.text}
                      under={l.english}
                      speech={lineSpeech}
                      onPlay={lineSpeech ? () => voice.say(l.text, lineSpeech) : undefined}
                    />
                  ))}
                </View>
                <Help>{`Another round asks ${missedCount === 1 ? 'it' : 'them'} first, and so does the next practice.`}</Help>
              </RoundSection>
            ) : null}
            {problem ? (
              <ErrorNote message={problem} onRetry={() => { setProblem(undefined); setSaved(false); }} />
            ) : null}
          </RoundCard>
        </View>
      </Screen>
    );
  }

  // An answer to their question can be any that fits, so it's shown beside the prepared one, not compared with it.
  const comparison = revealed && typed.trim() && answers.length && line?.kind !== 'answer' ? compareTypedAnswer(answers, typed, speechLang) : undefined;
  const centered = { textAlign: 'center' } as const;
  let front: React.ReactNode;
  let back: React.ReactNode;
  if (onLine && line) {
    front = (
      <View style={{ alignItems: 'center', gap: space.m }}>
        <Text style={{ ...type.headline, color: c.textSecondary, ...centered }}>{askedOf(line.kind, cramLanguage ? languageName(cramLanguage) : undefined)}</Text>
        {line.kind === 'answer' && line.question ? (
          <>
            <Text accessibilityLanguage={lineSpeech} style={{ ...type.heroLong, color: c.text, ...centered }}>{line.question.text}</Text>
            <View style={{ flexDirection: 'row', gap: space.s, alignSelf: 'stretch' }}>
              {lineSpeech ? <Button variant="secondary" label="Play the question" style={{ flex: 1 }} onPress={playQuestion} /> : null}
              {questionEnglish || revealed ? null : <Button variant="secondary" label="Show the English" style={{ flex: 1 }} onPress={() => setQuestionEnglish(true)} />}
            </View>
            {questionEnglish || revealed ? <Text style={{ ...type.subhead, color: c.textSecondary, ...centered }}>{line.question.english}</Text> : null}
          </>
        ) : (
          <Text style={{ ...type.heroLong, color: c.text, ...centered }}>{line.english}</Text>
        )}
        {line.aspect ? <AspectChip aspect={line.aspect} /> : null}
        {line.talk ? <Help>{line.talk}</Help> : null}
      </View>
    );
    back = revealed ? (
      <View style={{ gap: space.m }}>
        <View style={{ alignItems: 'center', gap: space.s }}>
          {line.kind === 'answer' ? <Text style={{ ...type.headline, color: c.textSecondary, ...centered }}>Your answer, ready</Text> : null}
          <Text accessibilityLanguage={lineSpeech} style={{ ...type.heroLong, color: c.text, ...centered }}>{line.text}</Text>
          {line.reading ? <><RomanOnly><Text style={{ ...type.subhead, color: c.textSecondary, ...centered }}>{line.reading}</Text></RomanOnly><RomanizationButton /></> : null}
          {line.kind === 'answer' ? <Text style={{ ...type.subhead, color: c.textSecondary, ...centered }}>{line.english}</Text> : null}
        </View>
        {line.kind === 'answer' && typed.trim() ? <Help>{`${spokenIn ? 'You said' : 'Yours'}: ${typed.trim()}`}</Help> : null}
        {comparison ? <TypedDiff comparison={comparison} showExpected={false} lang={speechLang} typedLabel={spokenIn ? 'You said' : 'Yours'} /> : null}
        {cramLanguage ? <AlsoSaid language={cramLanguage} phrases={also} say={(text, speech) => void voice.say(text, speech)} /> : null}
        {lineWords.length ? (
          <View style={{ gap: space.s }}>
            <Text accessibilityRole="header" style={{ ...type.headline, color: c.text }}>Words to watch</Text>
            {lineWords.map((w) => <LineWordRow key={w.note.id} word={w} />)}
          </View>
        ) : null}
      </View>
    ) : undefined;
  } else if (onLine) {
    front = <Help>This line isn't in the cram anymore.</Help>;
  } else if (!note) {
    front = <Help>This word isn't in your decks anymore.</Help>;
  } else if (rendered) {
    front = (
      <View style={{ gap: space.m }}>
        <Text style={{ ...type.headline, color: c.textSecondary, ...centered }}>{language ? `Say it in ${languageName(language)}` : 'Say the word'}</Text>
        <Side key={`${note.id}-front`} side={rendered.front} which="front" revealed={revealed} showHints={showHints || revealed} thaiSize={thaiSize} speechLang={rendered.speechLang} />
      </View>
    );
    back = revealed ? (
      <View style={{ gap: space.m }}>
        <CardBack
          key={`${note.id}-back`}
          parts={cardParts(rendered.back.blocks)}
          check={<AnswerCheck comparison={comparison} spoken={spokenIn} lang={rendered.speechLang} partner={<AspectPartnerTyped note={note} card={reverse} answers={answers} typed={typed} />} />}
          showHints={showHints}
          thaiSize={thaiSize}
          speechLang={rendered.speechLang}
          gloss={glossFor(reverse, note)}
        />
      </View>
    ) : undefined;
  } else {
    front = <Text style={{ ...type.title, color: c.text, ...centered }}>{plain?.question || headword(note)}</Text>;
    back = revealed ? <Text style={{ ...type.headline, color: c.text, ...centered }}>{plain?.answer ?? ''}</Text> : undefined;
  }

  // A button marks as a swipe does: the card flashes the color of the mark, as in Review.
  const markAndMove = (got: boolean) => {
    motion.current?.flash(got ? 3 : 1);
    mark(got);
  };
  const swipe = swipeOn && revealed;
  const typeHint = `${line?.kind === 'answer' ? 'Type your answer' : 'Type it'}${spoken.available ? ' (or say it)' : ''}`;
  return (
    <RomanizationProvider always={showHints}>
    <View style={{ flex: 1, paddingBottom: revealed && !keyboardHold.held ? 0 : keyboardPadding(keyboard, insets.bottom) }}>
    {keyboardHold.box}
    <Screen
      title="Practice"
      largeTitle={false}
      lockGesture={swipe}
      footer={revealed ? (
        <MarkButtons onMark={markAndMove} />
      ) : (
        <View style={{ gap: space.m }}>
          {typeable ? (
            <View style={{ gap: space.s }}>
              <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Field compact label={typeHint} placeholder={typeHint} value={typed} onChangeText={(t) => { setTyped(t); setSpokenIn(false); }} onSubmitEditing={reveal} submitBehavior="submit" autoFocus={keyboardHold.held} autoCapitalize="none" autoCorrect={false} keyboardLanguage={speechLang} />
                </View>
                <SpeakButton spoken={spoken} light />
              </View>
              {language ?? cramLanguage ? <ListeningNote spoken={spoken} language={languageName((language ?? cramLanguage)!)} /> : null}
            </View>
          ) : null}
          <FootButton label={typed.trim() ? 'Check' : 'Show answer'} onPress={reveal} />
        </View>
      )}
    >
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
      <PracticeCard
        questionKey={`${noteId ?? ''}|${turn}`}
        cardKey={`${noteId ?? ''}|${turn}|${revealed}`}
        swipe={swipe}
        motion={motion}
        onMark={markAndMove}
        // The words left after this one: a missed word comes back, so they aren't the ones not seen yet.
        waiting={round.queue.length - 1}
        progress={<RoundProgress {...roundStrip(round)} total={total} />}
        front={<View style={{ width: '100%' }}>{front}</View>}
        back={back}
      />
      </View>
    </Screen>
    </View>
    </RomanizationProvider>
  );
}

/** What a line asks for, over its prompt. */
function askedOf(kind: PracticeLine['kind'], language: string | undefined): string {
  const inLanguage = language ? ` in ${language}` : '';
  if (kind === 'answer') return 'They may ask';
  if (kind === 'ask') return `Ask them${inLanguage}`;
  return `Say it${inLanguage}`;
}

/** A word or line missed in the round, with its meaning under it and a button to hear it. */
function MissedRow({ text, under, speech, onPlay, first }: { text: string; under?: string; speech?: string; onPlay?: () => void; first: boolean }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 56, paddingVertical: space.s, borderTopWidth: first ? 0 : hairline, borderTopColor: c.border }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text accessibilityLanguage={speech} style={{ ...type.headline, color: c.text }}>{text}</Text>
        {under ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{under}</Text> : null}
      </View>
      {onPlay ? <PlayButton label={`Play ${text}`} onPress={onPlay} /> : null}
    </View>
  );
}
