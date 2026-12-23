import * as Speech from 'expo-speech';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { againPrompts, answerReading, checkAnswer, drillPrompts, formGiven, otherAnswers, promptKeys, type DrillRequest, type FormPrompt, type PracticeRecord, type Verdict } from '../core/forms';
import { failureText } from '../core/failure';
import { noteWithExample } from '../core/grammar';
import type { Repo } from '../db/repo';
import type { Api } from '../reader/api';
import { practicingPoints } from '../reader/grammar';
import { haptic } from './haptics';
import { Button, Card, EmptyState, Field, HeaderAction, Help, Icon, Loading, Screen, Tappable, Text } from './kit';
import { AnswerReading } from './AnswerReading';
import { hairline, MIN_TAP, radius, space, type, useTheme, readable } from './theme';
import { keyboardPadding } from './useKeyboardInset';
import { useReservedKeyboard } from './useReservedKeyboard';
import { TranslationRow } from './TranslationRow';
import { TapSentence } from './TapSentence';
import { useGlossAhead } from './useSentenceGloss';
import { LANGUAGES } from '../reader/languages';
import type { Language } from '../reader/api';
import { stopSpeechIfRunning, usePhoneSpeech } from './usePhoneSpeech';
import { AnswerChoice } from './AnswerChoice';
import { useAnswerModeToolbar, type AnswerMode } from './AnswerModeMenu';
import type { CardMotion } from './SwipeCard';
import { PracticeCard } from './tools/PracticeCard';
import { Status } from './tools/ToolScreen';
import { RoundProgress } from './RoundProgress';
import { RoundScore } from './RoundScore';

interface Answered {
  prompt: FormPrompt;
  given: string;
  verdict: Verdict;
  /** The rows it was logged as, one for each form the prompt stands for, which counting an "almost" marks right. */
  records: PracticeRecord[];
  /** "Almost" that the user chose to count. */
  counted: boolean;
}

const isRight = (a: Answered) => a.verdict === 'right' || a.counted;

/**
 * Practicing forms: the prompts `request` asks for (`drillPrompts`), one at a time, then how it
 * went. Each answer is written as it's given (`addPractice`), before the drill moves on. Nothing
 * here touches a card's schedule or the Anki collection. Grammar practiced in Read & Listen
 * (`readerApi`, null while it's off) is asked first, and each answer names its grammar point.
 */
export function FormsDrill({ repo, readerApi, request, onDone, onOpenGrammar }: {
  repo: Repo;
  readerApi: Api | null;
  request: DrillRequest;
  onDone: () => void;
  /** Opens a grammar point's page; missing while Read & Listen is off, since the page needs it. */
  onOpenGrammar?: (id: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const c = useTheme();
  const [prompts, setPrompts] = useState<FormPrompt[] | null>(null);
  const [notice, setNotice] = useState<string>();
  const [index, setIndex] = useState(0);
  const [answered, setAnswered] = useState<Answered[]>([]);
  const [typed, setTyped] = useState('');
  // One answer box serves every typed prompt, so the keyboard stays up from one to the next; focused again if a tap had put it away.
  const input = useRef<TextInputInstance>(null);
  useEffect(() => { input.current?.focus(); }, [index]);
  // "In a sentence" is always typed; otherwise the last choice made, on any drill.
  const typeOnly = request.kind === 'pattern' && request.sentence;
  const [mode, setMode] = useState<AnswerMode>('pick');
  // Set while an answer is being written: a second tap must not answer the same prompt twice.
  const busy = useRef(false);
  const answeredIndex = useRef(-1);
  // The rows already written for the prompt on screen: a save that fails partway, then answered
  // again, writes only the forms it hadn't reached, rather than the first ones twice. Above the
  // early return below, as every hook must be.
  const written = useRef<{ prompt?: FormPrompt; rows: Map<string, PracticeRecord> }>({ rows: new Map() });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  const speech = usePhoneSpeech(repo);
  useEffect(() => () => { Speech.stop(); }, []);

  useEffect(() => {
    setLoadError(null);
    (async () => {
      const [notes, cards, practice, saved, practicing, { dayStartsAtHour }] = await Promise.all([
        repo.listNotes(), repo.listCards(), repo.listPractice(), repo.formsAnswerMode(), practicingPoints(readerApi), repo.collectionSettings(),
      ]);
      const built = drillPrompts(request, { notes, cards, practice, dayStartsAtHour, practicing });
      setMode(typeOnly ? 'type' : saved);
      setNotice(built.notice);
      setPrompts(built.prompts);
    })().catch((e) => setLoadError(failureText(e, { what: "Couldn't load the forms to practice.", next: 'Try again.' })));
  }, [repo, loads]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = !!prompts && index >= prompts.length;
  const prompt = prompts?.[index];
  const current = answered.length > index ? answered[index] : undefined;
  const picking = (mode === 'pick' || !!prompt?.pickOnly) && !!prompt?.choices;
  const switchMode = (m: AnswerMode) => { setMode(m); repo.saveFormsAnswerMode(m); };
  // The keyboard's height pads the whole screen, so the field, Check and Next in the footer stay above it.
  // Applied in one frame, as WaniKani's: a button under an animated footer can miss its first tap.
  const keyboard = useReservedKeyboard(prompt && !picking && !current ? String(index) : '', prompt?.say?.lang, false);
  // Pick or Type, in the header's menu. A form that can only be picked (a gender) dims Type without changing the saved choice.
  const toolbar = useAnswerModeToolbar(typeOnly || !prompt || done ? null : { mode: picking ? 'pick' : mode, typeOff: !!prompt.pickOnly && !!prompt.choices, onChange: switchMode });
  const motion = useRef<CardMotion | null>(null);

  if (!prompts) return <Screen title="Practice forms" largeTitle={false}><Loading error={loadError} onRetry={() => setLoads((n) => n + 1)} /></Screen>;

  // Under every form the prompt stands for (`promptKeys`), so each keeps its own history.
  const log = async (p: FormPrompt, correct: boolean, given: string) => {
    if (written.current.prompt !== p) written.current = { prompt: p, rows: new Map() };
    const { rows } = written.current;
    const practicedAt = new Date().toISOString();
    for (const key of promptKeys(p)) {
      if (rows.has(key)) continue;
      const record: PracticeRecord = { noteId: p.noteId, key, correct, practicedAt, given };
      await repo.addPractice(record);
      rows.set(key, record);
    }
    return [...rows.values()];
  };

  const answer = async (given: string, picked = false) => {
    if (!prompt || current || busy.current || answeredIndex.current === index) return;
    busy.current = true;
    try {
      // A pick is the form or it isn't: a choice one accent away is another form, not a typo.
      const verdict: Verdict = picked ? (prompt.answers.includes(given) ? 'right' : 'wrong') : checkAnswer(given, prompt.answers, prompt.otherForms?.map((o) => o.text));
      const records = await log(prompt, verdict === 'right', given);
      if (verdict === 'right') haptic.right(); else haptic.wrong();
      setAnswered((a) => [...a, { prompt, given, verdict, records, counted: false }]);
      // The right form, heard once after every answer; nothing when the note's language isn't known.
      play(prompt);
      // `busy` clears before the answer is drawn: a tap in between mustn't log this prompt again.
      answeredIndex.current = index;
    } catch (e) {
      Alert.alert("Couldn't save this answer", failureText(e, { next: 'Answer it again.' }));
    } finally {
      busy.current = false;
    }
  };

  const play = (p: FormPrompt) => { if (p.say) { void stopSpeechIfRunning().then(() => speech.sayWord(p.say!.text, p.say!.lang)); } };

  /** A typed answer marked correct, or taken back: its rows turn right or wrong, so no miss is left to ask it again or show in the history. */
  const markCorrect = async (correct: boolean) => {
    if (!current || current.verdict === 'right' || current.counted === correct || busy.current) return;
    busy.current = true;
    try {
      // An accent slip is logged right already: taking the mark back leaves it so.
      for (const record of current.records) await repo.markPractice(record, correct || current.verdict === 'almost');
      haptic.success();
      setAnswered((a) => a.map((x, i) => (i === index ? { ...x, counted: correct } : x)));
    } catch (e) {
      Alert.alert(correct ? "Couldn't mark it correct" : "Couldn't undo that", failureText(e, { next: 'Try again.' }));
    } finally {
      busy.current = false;
    }
  };

  // Only from the prompt on screen, once it's answered: a double tap mustn't skip the next one, which
  // left the drill on an index with no answer to show and no way to answer it.
  const next = () => {
    if (!current) return;
    setTyped('');
    setIndex((i) => (i === index ? i + 1 : i));
  };

  const missed = answered.filter((a) => !isRight(a));
  // Its choices reshuffled: the summary just showed every answer, so the same places would give them away.
  const again = () => {
    setPrompts(againPrompts(missed.map((a) => a.prompt)));
    setAnswered([]);
    setIndex(0);
    answeredIndex.current = -1;
    setTyped('');
  };

  if (!prompts.length) {
    return (
      <Screen title="Practice forms" largeTitle={false} footer={<Button label="Done" onPress={onDone} />}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: space.m }}>
          <EmptyState icon="textformat" title="Nothing to practice" body={'None of these words list forms that can be asked here. Forms come from each note\'s Forms field, one per line, like "present · yo: espero".'} />
          {notice ? <Help>{notice}</Help> : null}
        </ScrollView>
      </Screen>
    );
  }

  if (done) {
    return (
      <Screen
        title="Practice forms"
        largeTitle={false}
        footer={
          <>
            {missed.length ? <Button label={missed.length === 1 ? 'Practice the missed one again' : 'Practice the missed ones again'} variant="secondary" onPress={again} /> : null}
            <Button label="Done" onPress={onDone} />
          </>
        }
      >
        <Summary answered={answered} notice={notice} />
      </Screen>
    );
  }

  if (!prompt) return null;
  const last = index === prompts.length - 1;
  const footer = (
    <View style={{ gap: space.s }}>
      {picking ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {prompt.choices!.map((choice) => (
            <ChoiceButton key={choice} speech={prompt.say?.lang} label={choice} state={choiceState(choice, prompt, current)} onPress={() => answer(choice, true)} />
          ))}
        </View>
      ) : (
        <>
          {mode === 'pick' && !prompt.choices ? <Help>This one is typed: there are no other forms to pick from.</Help> : null}
          <Field
            ref={input}
            label="Your answer"
            value={current ? current.given : typed}
            onChangeText={setTyped}
            locked={!!current}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            autoFocus
            returnKeyType="done"
            keyboardLanguage={prompt.say?.lang}
            onSubmitEditing={() => { if (current) next(); else if (typed.trim()) answer(typed); }}
            submitBehavior="submit"
            error={!!current && !isRight(current)}
          />
        </>
      )}
      {current
        ? <Button label={last ? 'See how you did' : 'Next'} onPress={next} />
        : picking
          ? <Button variant="secondary" label="I don't know" onPress={() => answer('', true)} />
          : <Button label="Check" onPress={() => answer(typed)} disabled={!typed.trim()} />}
    </View>
  );

  return (
    <View style={{ flex: 1, paddingBottom: picking ? 0 : keyboardPadding(keyboard, insets.bottom) }}>
    <Screen title="Practice forms" largeTitle={false} toolbar={toolbar} footer={footer}>
      <PracticeCard
        questionKey={String(index)}
        cardKey={`${index}|${current ? 'answered' : 'open'}`}
        swipe={false}
        motion={motion}
        onMark={() => {}}
        onPlay={current && prompt.say ? () => play(prompt) : undefined}
        speech={prompt.say?.lang}
        front={(
          <View style={{ gap: space.xl, width: '100%' }}>
            <RoundProgress results={prompts.map((_, i) => (answered[i] ? isRight(answered[i]) : undefined))} total={prompts.length} at={index} />
            <Question prompt={prompt} reveal={current ? prompt.answers[0] : undefined} />
          </View>
        )}
        back={current ? <Feedback answered={current} picked={picking} onMark={markCorrect} onOpenGrammar={onOpenGrammar} /> : undefined}
      />
    </Screen>
    </View>
  );
}

/** The word (the focus), what's asked about it (small, as context), and the example sentence with a gap where the answer goes. */
function Question({ prompt, reveal }: { prompt: FormPrompt; reveal?: string }) {
  const c = useTheme();
  const sentenceLanguage = (Object.keys(LANGUAGES) as Language[]).find((l) => LANGUAGES[l].speech === prompt.say?.lang);
  const asked = [prompt.group, prompt.label].filter(Boolean).join(' · ');
  useGlossAhead(sentenceLanguage, prompt.sentence ? `${prompt.sentence.before}${prompt.answers[0]}${prompt.sentence.after}` : '', prompt.sentence?.translation ?? '');
  // The meaning is hidden until asked for: it can give the word away. The question is remounted for each prompt, so it hides again.
  const [showMeaning, setShowMeaning] = useState(false);
  return (
    <View style={{ alignItems: 'center', gap: space.s }}>
      {prompt.gap ? (
        <Text
          accessibilityLabel={`${reveal ? reveal : 'blank'} ${prompt.headword}`}
          accessibilityLanguage={prompt.say?.lang}
          style={{ ...type.cardFront, color: c.text, textAlign: 'center' }}
        >
          <Text style={{ color: c.accent, textDecorationLine: 'underline' }}>{reveal ?? '___'}</Text>
          {` ${prompt.headword}`}
        </Text>
      ) : (
        <Text accessibilityLanguage={prompt.say?.lang} style={{ ...type.cardFront, color: c.text, textAlign: 'center' }}>{prompt.headword}</Text>
      )}
      {prompt.meaning ? (
        showMeaning ? (
          <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{prompt.meaning}</Text>
        ) : (
          <Tappable
            onPress={() => { haptic.select(); setShowMeaning(true); }}
            accessibilityRole="button"
            accessibilityLabel="Show meaning"
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: MIN_TAP, paddingHorizontal: space.m }}
          >
            <Icon name="eye" size={16} color={c.textSecondary} />
            <Text style={{ ...type.subhead, color: c.textSecondary }}>Show meaning</Text>
          </Tappable>
        )
      ) : null}
      <View style={{ paddingHorizontal: space.m, paddingVertical: space.xs, borderRadius: radius.pill, backgroundColor: c.fill }}>
        <Text style={{ ...type.subhead, color: c.textSecondary }}>{asked}</Text>
      </View>
      {prompt.sentence ? (
        <View style={{ alignItems: 'center', gap: space.xs, marginTop: space.s }}>
          {reveal && sentenceLanguage ? (
            <TapSentence language={sentenceLanguage} english={prompt.sentence.translation ?? ''} style={{ ...type.title, fontWeight: '600', color: c.text }} markStyle={{ color: c.accent, textDecorationLine: 'underline' }} center segments={[{ text: prompt.sentence.before, marked: false }, { text: reveal, marked: true }, { text: prompt.sentence.after, marked: false }]}>
              <Text accessibilityLanguage={prompt.say?.lang} style={{ ...type.title, fontWeight: '600', color: c.text, textAlign: 'center' }}>
                {prompt.sentence.before}
                <Text style={{ color: c.accent, textDecorationLine: 'underline' }}>{reveal}</Text>
                {prompt.sentence.after}
              </Text>
            </TapSentence>
          ) : (
            <Text
              // VoiceOver reads the underscores of the gap badly: it says "blank" until the answer fills it.
              accessibilityLabel={reveal ? undefined : `${prompt.sentence.before} blank ${prompt.sentence.after}`}
              accessibilityLanguage={prompt.say?.lang}
              style={{ ...type.title, fontWeight: '600', color: c.text, textAlign: 'center' }}
            >
              {prompt.sentence.before}
              <Text style={{ color: c.accent, textDecorationLine: 'underline' }}>{reveal ?? '_____'}</Text>
              {prompt.sentence.after}
            </Text>
          )}
          {prompt.sentence.translation ? (
            <TranslationRow centered>
              <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{prompt.sentence.translation}</Text>
            </TranslationRow>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** A choice before answering, the answer, the wrong one picked, or another. Also the grammar drill's (tools/GrammarDrill.tsx). */
export type ChoiceState = 'open' | 'right' | 'wrongPick' | 'other';

function choiceState(choice: string, prompt: FormPrompt, current?: Answered): ChoiceState {
  if (!current) return 'open';
  if (choice === prompt.answers[0]) return 'right';
  return choice === current.given ? 'wrongPick' : 'other';
}

export function ChoiceButton({ label, state, onPress, speech }: { label: string; state: ChoiceState; onPress: () => void; /** The language's speech tag, so the choice draws in its font. */ speech?: string }) {
  return (
    <AnswerChoice
      layout="grid"
      state={state === 'wrongPick' ? 'wrong' : state}
      onPress={onPress}
      label={label}
      lang={speech}
      style={{ flexBasis: '48%', flexGrow: 1 }}
    />
  );
}

function Feedback({ answered, picked, onMark, onOpenGrammar }: { answered: Answered; picked: boolean; onMark: (correct: boolean) => void; onOpenGrammar?: (id: string) => void }) {
  const answer = answered.prompt.answers[0];
  // Which of the word's forms a wrong answer was, so the contrast being drilled is named.
  const given = answered.verdict === 'wrong' ? formGiven(answered.given, answered.prompt) : undefined;
  const reading = <AnswerReading reading={answerReading(answered.prompt.answers)} center />;
  const others = otherAnswers(answered.prompt.answers);
  const grammar = <GrammarLine grammar={answered.prompt.grammar} onOpen={onOpenGrammar} />;
  if (answered.verdict === 'right') {
    return (
      <View style={{ gap: space.s }}>
        <View style={{ alignItems: 'center' }}><Status tone="good">Right.</Status></View>
        {reading}
        {grammar}
      </View>
    );
  }
  if (answered.counted) {
    return (
      <View style={{ gap: space.s }}>
        <View style={{ alignItems: 'center' }}><Status tone="good">{`Marked correct: ${answer}`}</Status></View>
        {reading}
        <Button label="Undo" variant="tinted" size="small" onPress={() => onMark(false)} style={{ marginTop: space.xs }} />
        {grammar}
      </View>
    );
  }
  if (answered.verdict === 'almost') {
    return (
      <View style={{ gap: space.s }}>
        <View style={{ alignItems: 'center' }}><Status tone="warn">{`Almost: ${answer}`}</Status></View>
        {reading}
        <Help>Only an accent or a mark differs, and that can make it a different form.</Help>
        <Button label="Mark correct" variant="tinted" size="small" onPress={() => onMark(true)} style={{ marginTop: space.xs }} />
        {grammar}
      </View>
    );
  }
  return (
    <View style={{ gap: space.s }}>
      <View style={{ alignItems: 'center' }}><Status tone="bad">{`Not quite. It's ${answer}.`}</Status></View>
      {reading}
      {!picked && !given && answered.given.trim() ? <Help>{`You typed ${answered.given.trim()}`}</Help> : null}
      {given ? <Help>{`${answered.given.trim()} is ${given}.`}</Help> : null}
      {others.length ? <Help>{`Also right: ${others.join(', ')}`}</Help> : null}
      {picked ? null : <Button label="Mark correct" variant="tinted" size="small" onPress={() => onMark(true)} style={{ marginTop: space.xs }} />}
      {grammar}
    </View>
  );
}

/** The grammar point the form is (docs/grammar.md), under a rule at the foot of the result. Shown only once answered, as its examples can give a form away. */
function GrammarLine({ grammar, onOpen }: { grammar?: FormPrompt['grammar']; onOpen?: (id: string) => void }) {
  const c = useTheme();
  if (!grammar) return null;
  return (
    <View style={{ borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.s, marginTop: space.xs, gap: space.xs }}>
      <Text style={{ ...type.footnote, color: c.textSecondary }}>
        <Text style={{ fontWeight: '600', color: c.text }}>{`${grammar.name}.`}</Text>
        {` ${noteWithExample(grammar)}.`}
      </Text>
      {onOpen ? (
        <View style={{ alignSelf: 'flex-start' }}>
          <HeaderAction label={`More about ${grammar.name}`} onPress={() => onOpen(grammar.id)} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * The answers by what was asked ("counting word", "present"), in the order each kind first came up,
 * so a heading says it once instead of every row repeating it. Within a kind, the order asked.
 */
function summarySections(answered: Answered[]): { title: string; rows: Answered[] }[] {
  const sections: { title: string; rows: Answered[] }[] = [];
  for (const a of answered) {
    const title = a.prompt.group || a.prompt.label;
    const section = sections.find((s) => s.title === title);
    if (section) section.rows.push(a); else sections.push({ title, rows: [a] });
  }
  return sections;
}

function Summary({ answered, notice }: { answered: Answered[]; notice?: string }) {
  const c = useTheme();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.l, gap: space.m }}>
      <RoundScore right={answered.filter(isRight).length} asked={answered.length} what="right" />
      {summarySections(answered).map(({ title, rows }) => (
        <View key={title} style={{ gap: space.xs }}>
          {title ? <Text accessibilityRole="header" style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary, paddingHorizontal: space.xs }}>{title}</Text> : null}
          <Card style={{ gap: 0, paddingVertical: space.xs }}>
            {rows.map((a, i) => {
              // Under a form group ("present"), the form says which one ("yo"); otherwise the heading already said it.
              const asked = [a.prompt.headword, a.prompt.group ? a.prompt.label : ''].filter(Boolean).join(' · ');
              return (
                <View
                  key={i}
                  accessible
                  accessibilityLabel={`${[asked, title].filter(Boolean).join(', ')}: ${a.prompt.answers[0]}. ${isRight(a) ? 'Right' : a.given.trim() ? `Wrong, you answered “${a.given}”` : "Wrong, you didn't know it"}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 52, paddingVertical: space.s, borderTopWidth: i ? hairline : 0, borderTopColor: c.border }}
                >
                  <Text style={{ ...type.subhead, color: c.textSecondary, width: 130 }}>{asked}</Text>
                  <View style={{ flex: 1, gap: space.xs }}>
                    <Text style={{ ...type.headline, color: c.text }}>{a.prompt.answers[0]}</Text>
                    <AnswerReading reading={answerReading(a.prompt.answers)} />
                    {a.counted ? <Text style={{ ...type.footnote, color: c.warning }}>{a.verdict === 'almost' ? 'Missed the accent, but marked right' : 'Marked correct'}</Text> : null}
                    {!isRight(a) ? <Text style={{ ...type.footnote, color: c.danger }}>{a.given.trim() ? `You answered “${a.given}”` : "You didn't know it"}</Text> : null}
                  </View>
                  <Icon name={isRight(a) ? 'checkmark' : 'xmark'} size={18} color={isRight(a) ? c.countDue : c.danger} weight="bold" />
                </View>
              );
            })}
          </Card>
        </View>
      ))}
      {notice ? <Help>{notice}</Help> : null}
    </ScrollView>
  );
}
