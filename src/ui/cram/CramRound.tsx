import { usePreventRemove } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, ScrollView, Text, View } from 'react-native';
import type { NoteStore } from '../../anki/noteService';
import { typeItAnswers } from '../../core/activeRecall';
import { isOmnilanguage, renderCard } from '../../core/cards';
import { cramLanguageOf, cramNotes, isLineRoundId, lastMissed, lineOfRoundId, practiceWords, withRound, type PracticeLine } from '../../core/cram';
import { cardsByNote, lineWordIndex, standingOf, wordsOfLine } from '../../core/cramLines';
import { isPhraseRoundId } from '../../core/cramPhrases';
import { answerWord, currentWord, isRoundDone, partialRecord, roundRecord, startRound, wordsLeft, type RoundState } from '../../core/cramRound';
import { failureText } from '../../core/failure';
import { headword } from '../../core/forms';
import { readerLanguageOf } from '../../core/leechHint';
import { missedCardText } from '../../core/missedCard';
import { DEFAULT_THAI_TEXT_SIZE, type ThaiTextSize, withThaiLineHeight } from '../../core/script';
import { wantedLines } from '../../core/synonyms';
import { compareTypedAnswer } from '../../core/typedCompare';
import type { Card, Note, NoteType } from '../../core/types';
import { languageName } from '../../core/voices';
import { LANGUAGES } from '../../reader/languages';
import { usePhoneSpeech } from '../usePhoneSpeech';
import { Side } from '../CardSide';
import { haptic } from '../haptics';
import { Button, Card as Box, ErrorNote, Field, Help, Loading, ProgressBar, Screen } from '../kit';
import { ListeningNote, SpeakButton } from '../SpeakButton';
import { readable, space, type, useTheme } from '../theme';
import { TypedDiff } from '../TypedDiff';
import { saveCram, useCollection, useCramClock, useCrams } from '../useCrams';
import { useSpokenAnswer } from '../useSpokenAnswer';
import { useCardGlossing } from '../useCardGlossing';
import { useCardGlosses } from '../useCardGlosses';
import { useWordAudio } from '../useWordAudio';
import { useKeyboardScroll } from '../useKeyboardScroll';
import { LineWordRow } from './LineWords';

/** Whether a round id is a line's (a talking point's, or a phrase's), not a note's. */
const isLineId = (id: string) => isLineRoundId(id) || isPhraseRoundId(id);

/** What a round's items are called: "3 words", "1 line", "2 phrases", "4 words and phrases". */
function itemsText(ids: string[], lines: (PracticeLine | undefined)[]): string {
  const n = ids.length;
  const words = ids.filter((id) => !isLineId(id)).length;
  const phrasesOnly = lines.every((l) => !l || l.kind === 'phrase');
  const noun = !words ? (phrasesOnly ? 'phrase' : 'line') : words === n ? 'word' : phrasesOnly ? 'words and phrases' : 'words and lines';
  if (noun.includes(' ')) return `${n} ${noun}`;
  return n === 1 ? `1 ${noun}` : `${n} ${noun}s`;
}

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
  const c = useTheme();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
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
  const phone = usePhoneSpeech(repo);
  const answered = useRef(0);
  // Counts answers, so the screen resets for the next showing even when it is the same word again
  // (Missed it on the last word left puts that word straight back).
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    repo.listNoteTypes().then(setNoteTypes, () => undefined);
    repo.thaiTextSize().then(setThaiSize, () => undefined);
  }, [repo]);
  // The round is made once, from the words as they are when it opens.
  useEffect(() => {
    if (round || !cram || !collection.loaded) return;
    setRound(startRound(practiceWords(cram, cramNotes(cram, collection.notes).map((n) => n.id), clock), lastMissed(cram)));
  }, [cram, collection.loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = useMemo(() => new Map(collection.notes.map((n) => [n.id, n])), [collection.notes]);
  const wanted = useMemo(() => wantedLines(collection.notes), [collection.notes]);
  const noteId = round ? currentWord(round) : undefined;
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
  const [questionEnglish, setQuestionEnglish] = useState(false);
  const omni = !!note && isOmnilanguage(note);
  // Meaning asked, word answered: the note's reverse card, whether or not it has one.
  const reverse = { kind: 'reverse' } as Card;
  // The cards a round shows, for useCardGlosses to ask about their sentences (a word's home deck is its note's).
  const roundCards = useMemo(() => (round?.noteIds ?? []).filter((id) => byId.has(id)).map((id) => ({ noteId: id, kind: 'reverse' }) as Card), [round?.noteIds, byId]);
  const glossFor = useCardGlosses(glossing, roundCards, byId);
  const rendered = note && omni ? renderCard(note, 'reverse', wanted.get(note.id)) : undefined;
  const plain = note && !omni ? missedCardText(note, noteTypes.get(note.model), 't0') : undefined;
  const answers = line ? [line.text] : note && omni ? typeItAnswers(note, reverse) : [];
  const language = note ? readerLanguageOf(note) : undefined;
  const speechLang = line ? lineSpeech : rendered?.speechLang;
  const typeable = omni || (!!line && !!lineSpeech);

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
    haptic.success();
    // On a failure `saved` stays set, so it isn't tried again until Try again clears it.
    saveCram(repo, withRound(cram, roundRecord(round, new Date()))).catch((e) => {
      setProblem(failureText(e, { what: "Couldn't save the round.", next: 'Try again.' }));
    });
  }, [done, saved]); // eslint-disable-line react-hooks/exhaustive-deps

  const reveal = () => {
    haptic.tap();
    Keyboard.dismiss();
    spoken.cancel();
    setRevealed(true);
    if (note && language) playWord(headword(note), language).catch(() => undefined);
    if (line && lineSpeech) phone.sayLine(line.text, lineSpeech, false);
  };
  const playQuestion = () => {
    if (!line?.question || !lineSpeech) return;
    haptic.tap();
    phone.sayLine(line.question.text, lineSpeech, false);
  };
  const mark = (got: boolean) => {
    if (!round) return;
    haptic.answer();
    answered.current++;
    setTurn(answered.current);
    setRound(answerWord(round, got));
  };

  if (!cram || !round) return <Screen title="Practice" largeTitle={false}><Loading /></Screen>;
  if (empty) {
    return (
      <Screen title="Practice" largeTitle={false} footer={<Button label="Done" onPress={onDone} />}>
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
    const missedIds = [...missedNotes.map((n) => n.id), ...missedLines.map((l) => l.id)];
    const missedWhat = itemsText(missedIds, missedLines);
    const gotAll = round.noteIds.length === 1 ? 'You got it the first time.' : `You got all ${itemsText(round.noteIds, round.noteIds.filter(isLineId).map((id) => lineOfRoundId(cram, id)))} the first time.`;
    return (
      <Screen title="Practice" largeTitle={false} footer={<Button label="Done" onPress={onDone} />}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: space.m }}>
          <Text style={{ ...type.title, color: c.text }}>Done</Text>
          <Help>
            {missedCount
              ? `You missed ${missedWhat} the first time. Practice again any time and ${missedCount === 1 ? "it'll" : "they'll"} come first.`
              : gotAll}
          </Help>
          {missedNotes.length ? <Help>{missedNotes.map(headword).join(', ')}</Help> : null}
          {missedLines.map((l) => (
            <View key={l.id}>
              <Text style={{ ...withThaiLineHeight(type.body, l.text), color: c.text }}>{l.text}</Text>
              <Text style={{ ...type.footnote, color: c.textSecondary }}>{l.english}</Text>
            </View>
          ))}
          {problem ? (
            <ErrorNote message={problem} onRetry={() => { setProblem(undefined); setSaved(false); }} />
          ) : null}
        </ScrollView>
      </Screen>
    );
  }

  // An answer to their question can be any that fits, so it's shown beside the prepared one, not compared with it.
  const comparison = revealed && typed.trim() && answers.length && line?.kind !== 'answer' ? compareTypedAnswer(answers, typed, speechLang) : undefined;
  return (
    <Screen
      title="Practice"
      largeTitle={false}
      footer={revealed ? (
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Button variant="secondary" label="Missed it" style={{ flex: 1 }} onPress={() => mark(false)} />
          <Button label="Got it" style={{ flex: 1 }} onPress={() => mark(true)} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
          {typeable ? <SpeakButton spoken={spoken} /> : null}
          <Button label={typed.trim() ? 'Check' : 'Show answer'} style={{ flex: 1 }} onPress={reveal} />
        </View>
      )}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...readable, padding: space.l, paddingBottom: space.l + bottomPadding, gap: space.m, flexGrow: 1 }} keyboardDismissMode="interactive" {...scrollProps}>
        <ProgressBar value={(total - wordsLeft(round)) / Math.max(1, total)} label={round.noteIds.some(isLineId) ? "Lines you've gotten so far" : "Words you've gotten so far"} />
        <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'right' }}>{`${wordsLeft(round)} left`}</Text>
        {onLine ? (
          line ? (
            <Box style={{ gap: space.m }}>
              <Text style={{ ...type.overline, color: c.textSecondary }}>{lineOverline(line.kind, cramLanguage ? languageName(cramLanguage) : undefined)}</Text>
              {line.kind === 'answer' && line.question ? (
                <>
                  <Text style={{ ...withThaiLineHeight(type.title, line.question.text), color: c.text }}>{line.question.text}</Text>
                  <View style={{ flexDirection: 'row', gap: space.s }}>
                    {lineSpeech ? <Button variant="secondary" label="Play the question" style={{ flex: 1 }} onPress={playQuestion} /> : null}
                    {questionEnglish || revealed ? null : <Button variant="secondary" label="Show the English" style={{ flex: 1 }} onPress={() => setQuestionEnglish(true)} />}
                  </View>
                  {questionEnglish || revealed ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{line.question.english}</Text> : null}
                </>
              ) : (
                <Text style={{ ...type.title, color: c.text }}>{line.english}</Text>
              )}
              {line.talk ? <Help>{line.talk}</Help> : null}
              {revealed ? (
                <>
                  <View style={{ height: 1, backgroundColor: c.border }} />
                  {line.kind === 'answer' ? <Text style={{ ...type.overline, color: c.textSecondary }}>Your answer, ready</Text> : null}
                  <Text style={{ ...withThaiLineHeight(type.title, line.text), color: c.text }}>{line.text}</Text>
                  {line.reading ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{line.reading}</Text> : null}
                  {line.kind === 'answer' ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{line.english}</Text> : null}
                  {line.kind === 'answer' && typed.trim() ? <Help>{`${spokenIn ? 'You said' : 'Yours'}: ${typed.trim()}`}</Help> : null}
                </>
              ) : null}
              {comparison ? <TypedDiff comparison={comparison} showExpected={false} lang={speechLang} typedLabel={spokenIn ? 'You said' : 'Yours'} /> : null}
              {revealed && lineWords.length ? (
                <View style={{ gap: space.s }}>
                  <Text style={{ ...type.overline, color: c.textSecondary }}>Words to watch</Text>
                  {lineWords.map((w) => <LineWordRow key={w.note.id} word={w} />)}
                </View>
              ) : null}
            </Box>
          ) : (
            <Help>This line isn't in the cram anymore.</Help>
          )
        ) : !note ? (
          <Help>This word isn't in your decks anymore.</Help>
        ) : (
          <Box style={{ gap: space.m }}>
            {rendered ? (
              <>
                <Text style={{ ...type.overline, color: c.textSecondary }}>{language ? `Say it in ${languageName(language)}` : 'Say the word'}</Text>
                <Side key={`${note.id}-front`} side={rendered.front} which="front" revealed={revealed} showHints={revealed} thaiSize={thaiSize} speechLang={rendered.speechLang} />
                {revealed ? (
                  <>
                    <View style={{ height: 1, backgroundColor: c.border }} />
                    <Side key={`${note.id}-back`} side={rendered.back} which="back" showHints thaiSize={thaiSize} speechLang={rendered.speechLang} gloss={glossFor(reverse, note)} />
                  </>
                ) : null}
              </>
            ) : (
              <>
                <Text style={{ ...type.title, color: c.text }}>{plain?.question || headword(note)}</Text>
                {revealed ? <Text style={{ ...type.headline, color: c.text }}>{plain?.answer ?? ''}</Text> : null}
              </>
            )}
            {comparison ? <TypedDiff comparison={comparison} showExpected={false} lang={rendered?.speechLang} typedLabel={spokenIn ? 'You said' : 'Yours'} /> : null}
          </Box>
        )}
        {!revealed && typeable ? (
          <>
            <Field label="Type it (or say it)" value={typed} onChangeText={(t) => { setTyped(t); setSpokenIn(false); }} onSubmitEditing={reveal} autoCapitalize="none" autoCorrect={false} keyboardLanguage={speechLang} placeholder={line ? (line.kind === 'answer' ? 'Type your answer' : 'Type the line') : 'Type the word'} />
            {language ?? cramLanguage ? <ListeningNote spoken={spoken} language={languageName((language ?? cramLanguage)!)} /> : null}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

/** What a line asks for, over its prompt. */
function lineOverline(kind: PracticeLine['kind'], language: string | undefined): string {
  const inLanguage = language ? ` in ${language}` : '';
  if (kind === 'answer') return 'They may ask';
  if (kind === 'ask') return `Ask them${inLanguage}`;
  return `Say it${inLanguage}`;
}
