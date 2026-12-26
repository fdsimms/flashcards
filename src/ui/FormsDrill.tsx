import React, { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { againPrompts, answerReading, drillPrompts, otherAnswers, promptKeys, type DrillRequest, type FormPrompt, type PracticeRecord, type Verdict } from '../core/forms';
import { FIXED_NOTE, settle } from '../core/secondTry';
import { RetryNote, useSecondTry } from './useSecondTry';
import { failureText } from '../core/failure';
import { noteWithExample } from '../core/grammar';
import type { Repo } from '../db/repo';
import type { Api } from '../reader/api';
import { practicingPoints } from '../reader/grammar';
import { formLead, formNote, taughtName } from '../tools/formAsk';
import { formBand } from '../tools/formBand';
import { chosenForms, formSets, type FormSets } from '../tools/formSets';
import { pageOpens } from '../tools/grammarBook/book';
import { formLabel, formPills } from '../tools/personLabels';
import { checkTense, compareTense, tenseGiven, tenseNudge, type Asked } from '../tools/tenseCards';
import { ownKey } from '../tools/verbTeaching';
import { ghostWords, nothing } from '../core/ghost';
import { Block, Ghost } from './Ghost';
import { haptic } from './haptics';
import { Button, EmptyState, Field, HeaderAction, Help, Icon, Loading, Screen, Text, TextButton } from './kit';
import { AnswerCompare } from './AnswerCompare';
import { AnswerReading } from './AnswerReading';
import { FormBand } from './FormBand';
import { hairline, MIN_TAP, radius, smooth, space, type, useTheme, usePaper, readable } from './theme';
import { useHeaderInset } from './useHeaderInset';
import { keyboardPadding } from './useKeyboardInset';
import { useReservedKeyboard } from './useReservedKeyboard';
import { TranslationRow } from './TranslationRow';
import { TapSentence } from './TapSentence';
import { useGlossAhead } from './useSentenceGloss';
import { LANGUAGES } from '../reader/languages';
import type { Language } from '../reader/api';
import { useRecordedVoice } from './useRecordedVoice';
import { AnswerChoice, useChoiceGap } from './AnswerChoice';
import { useAnswerModeToolbar, type AnswerMode } from './AnswerModeMenu';
import type { CardMotion } from './SwipeCard';
import { MarkCorrect } from './MarkCorrect';
import { SheetScroll, sheetFooter } from './SheetScroll';
import { OwnVerbLesson } from './VerbLesson';
import { CardSkeleton, PickSkeleton, SAMPLE_CHOICES } from './tools/CardSkeleton';
import { FootButton, PickFooter, PracticeCard } from './tools/PracticeCard';
import { RoundCard, RoundSection } from './tools/RoundResults';
import { Status } from './tools/ToolScreen';
import { RoundProgress } from './RoundProgress';

interface Answered {
  prompt: FormPrompt;
  given: string;
  verdict: Verdict;
  /** The rows it was logged as, one for each form the prompt stands for, which counting an "almost" marks right. */
  records: PracticeRecord[];
  /** "Almost" that the user chose to count. */
  counted: boolean;
  /** Spelled right on the second try: still a miss. */
  fixed?: boolean;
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
  /** Opens a grammar point's page, offered where the page has something to show (`pageOpens`). */
  onOpenGrammar: (id: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const paper = usePaper();
  const choiceGap = useChoiceGap();
  // The card isn't in a ScrollView, so nothing else moves it below the header.
  const header = useHeaderInset();
  const [prompts, setPrompts] = useState<FormPrompt[] | null>(null);
  const [notice, setNotice] = useState<string>();
  // Verbs of no group the drill asks for the first time: their tables come before the first question, as on a card.
  const [fresh, setFresh] = useState<ReturnType<FormSets['tables']>>([]);
  const [index, setIndex] = useState(0);
  const [answered, setAnswered] = useState<Answered[]>([]);
  const [typed, setTyped] = useState('');
  const retry = useSecondTry();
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
  const voice = useRecordedVoice(repo);
  useEffect(() => () => { voice.stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setLoadError(null);
    (async () => {
      const [notes, cards, practice, saved, done, practicing, { dayStartsAtHour }] = await Promise.all([
        repo.listNotes(), repo.listCards(), repo.listPractice(), repo.formsAnswerMode(), repo.formTablesDone(), practicingPoints(readerApi), repo.collectionSettings(),
      ]);
      const sets = request.kind === 'pattern' ? formSets(request.deck, { notes, cards, practice, done }) : undefined;
      const built = drillPrompts(request, { notes, cards, practice, dayStartsAtHour, practicing, takes: request.kind === 'pattern' && sets ? chosenForms(sets, request.sets) : () => true });
      setFresh(sets?.tables(built.prompts) ?? []);
      setMode(typeOnly ? 'type' : saved);
      setNotice(built.notice);
      setPrompts(built.prompts);
    })().catch((e) => setLoadError(failureText(e, { what: "Couldn't load the forms to practice.", next: 'Try again.' })));
  }, [repo, loads]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = !!prompts && index >= prompts.length;
  const prompt = prompts?.[index];
  // The form is heard after every answer, so it's recorded while it's asked.
  useEffect(() => { if (prompt?.say) voice.prepare(prompt.say.text, prompt.say.lang); }, [prompt]); // eslint-disable-line react-hooks/exhaustive-deps
  const current = answered.length > index ? answered[index] : undefined;
  const picking = (mode === 'pick' || !!prompt?.pickOnly) && !!prompt?.choices;
  const switchMode = (m: AnswerMode) => { setMode(m); repo.saveFormsAnswerMode(m); };
  // The keyboard's height pads the whole screen, so the field, Check and Next in the footer stay above it.
  // Applied in one frame, as WaniKani's.
  const keyboard = useReservedKeyboard(prompt && !fresh.length && !picking && !current ? String(index) : '', prompt?.say?.lang, false);
  // Pick or Type, in the header's menu. A form that can only be picked (a gender) dims Type without changing the saved choice.
  const toolbar = useAnswerModeToolbar(!typeOnly && !prompts && !loadError ? 'loading' : typeOnly || !prompt || fresh.length || done ? null : { mode: picking ? 'pick' : mode, typeOff: !!prompt.pickOnly && !!prompt.choices, onChange: switchMode });
  const motion = useRef<CardMotion | null>(null);

  if (!prompts && loadError) return <Screen title="Practice forms" largeTitle={false}><Loading error={loadError} onRetry={() => setLoads((n) => n + 1)} /></Screen>;
  if (!prompts) {
    return (
      <View style={{ flex: 1 }}>
      <Screen
        title="Practice forms"
        largeTitle={false}
        toolbar={toolbar}
        footer={typeOnly ? (
          <Ghost quiet>
            <PickFooter answered={false} onNext={nothing} check={<FootButton label="Check" onPress={nothing} />}><Field label="Your answer" value="" onChangeText={nothing} /></PickFooter>
          </Ghost>
        ) : (
          <PickSkeleton giveUp="I don't know">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: choiceGap }}>
              {SAMPLE_CHOICES.map((choice, i) => <ChoiceButton key={i} label={choice} state="open" onPress={nothing} />)}
            </View>
          </PickSkeleton>
        )}
      >
        <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
          <CardSkeleton total={request.kind === 'words' ? request.noteIds.length * request.perWord : request.limit ?? USUAL_ROUND}><View style={{ width: '100%' }}><Question prompt={SAMPLE_PROMPT} /></View></CardSkeleton>
        </View>
      </Screen>
      </View>
    );
  }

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

  const answer = async (sent: string, picked = false, show = false) => {
    if (!prompt || current || busy.current || answeredIndex.current === index) return;
    busy.current = true;
    try {
      // A pick is the form or it isn't: a choice one accent away is another form, not a typo.
      const asked = askedOf(prompt);
      const found: Verdict = picked ? (prompt.answers.includes(sent) ? 'right' : 'wrong') : checkTense(sent, asked);
      if (!picked && !show && retry.hold(sent, tenseNudge(sent, asked, found, prompt.say?.lang))) return;
      const { given, verdict, fixed } = picked ? { given: sent, verdict: found, fixed: undefined } : settle(retry.tried, sent, found);
      const records = await log(prompt, verdict === 'right', given);
      if (verdict === 'right') haptic.right(); else haptic.wrong();
      setAnswered((a) => [...a, { prompt, given, verdict, records, counted: false, fixed }]);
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

  const play = (p: FormPrompt) => (p.say ? voice.say(p.say.text, p.say.lang, { word: true }) : undefined);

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
    retry.clear();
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
    retry.clear();
    setTyped('');
  };

  if (!prompts.length) {
    return (
      <Screen title="Practice forms" largeTitle={false} footer={<FootButton label="Done" onPress={onDone} />}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: space.m }}>
          <EmptyState icon="textformat" title="Nothing to practice" body={'None of these words list forms that can be asked here. Forms come from each note\'s Forms field, one per line, like "present · yo: espero".'} />
          {notice ? <Help>{notice}</Help> : null}
        </ScrollView>
      </Screen>
    );
  }

  if (fresh.length) {
    const start = () => {
      // Kept quietly, as Review does: at worst the table comes up once more.
      void (async () => { for (const { language, own } of fresh) await repo.saveFormTableDone(ownKey(language, own.tense, own.verb.noteId)); })().catch(() => undefined);
      setFresh([]);
    };
    return (
      <Screen title={fresh.every((f) => f.own.verb.noteId === fresh[0].own.verb.noteId) ? 'New verb' : 'New verbs'} largeTitle={false} {...sheetFooter(paper, <Button label={`Practice ${prompts.length} ${prompts.length === 1 ? 'form' : 'forms'}`} onPress={start} />)}>
        <SheetScroll gap={space.xl}>
          {[...new Set(fresh.map((f) => f.language))].map((language) => <OwnVerbLesson key={language} language={language} verbs={fresh.filter((f) => f.language === language).map((f) => f.own)} />)}
        </SheetScroll>
      </Screen>
    );
  }

  if (done) {
    return (
      <Screen
        title="Practice forms"
        largeTitle={false}
        footer={(
          <View style={{ gap: space.m }}>
            {missed.length ? <FootButton label={missed.length === 1 ? 'Practice the missed one again' : 'Practice the missed ones again'} variant="secondary" onPress={again} /> : null}
            <FootButton label="Done" onPress={onDone} />
          </View>
        )}
      >
        <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
          <Summary answered={answered} notice={notice} />
        </View>
      </Screen>
    );
  }

  if (!prompt) return null;
  const last = index === prompts.length - 1;
  const band = formBand(languageOf(prompt), prompt.group, prompt.label);
  const footer = (
    <PickFooter
      answered={!!current}
      next={last ? 'See how you did' : 'Next'}
      onNext={next}
      giveUp={{ label: "I don't know", onPress: () => answer('', true) }}
      check={picking ? undefined : <FootButton label="Check" onPress={() => answer(typed)} disabled={!typed.trim() || typed.trim() === retry.tried?.given} />}
    >
      {picking ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: choiceGap }}>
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
            value={current && !current.fixed ? current.given : typed}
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
            tone={!current ? undefined : current.fixed ? 'near' : isRight(current) ? 'good' : current.verdict === 'almost' ? 'near' : 'bad'}
            warn={!current && !!retry.tried}
          />
          {!current && retry.tried ? <RetryNote tried={retry.tried} text={typed} onChangeText={setTyped} language={prompt.say?.lang} onShow={() => answer(retry.tried!.given, false, true)} /> : null}
        </>
      )}
    </PickFooter>
  );

  return (
    <View style={{ flex: 1, paddingBottom: picking ? 0 : keyboardPadding(keyboard, insets.bottom) }}>
    <Screen title="Practice forms" largeTitle={false} toolbar={toolbar} footer={footer}>
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
      <PracticeCard
        questionKey={String(index)}
        cardKey={`${index}|${current ? 'answered' : 'open'}`}
        swipe={false}
        band={band ? <FormBand band={band} /> : undefined}
        motion={motion}
        onMark={() => {}}
        onPlay={current && prompt.say ? () => play(prompt) : undefined}
        speech={prompt.say?.lang}
        waiting={prompts.length - index - 1}
        progress={<RoundProgress results={prompts.map((_, i) => (answered[i] ? isRight(answered[i]) : undefined))} total={prompts.length} at={index} />}
        front={<View style={{ width: '100%' }}><Question prompt={prompt} reveal={current ? prompt.answers[0] : undefined} note={picking ? undefined : noteOf(prompt)} /></View>}
        back={current ? <Feedback answered={current} picked={picking} onMark={markCorrect} onOpenGrammar={prompt.grammar && pageOpens(prompt.grammar.id, !!readerApi) ? onOpenGrammar : undefined} /> : undefined}
      />
      </View>
    </Screen>
    </View>
  );
}

/** How many a round with no limit is drawn as having until it's worked out. */
const USUAL_ROUND = 10;
/** What a round's first question is drawn as until it's here. */
const SAMPLE_PROMPT: FormPrompt = { noteId: '', key: '', headword: ghostWords(8), group: ghostWords(7), label: 'yo', answers: [], meaning: 'meaning', sentence: { before: ghostWords(12), after: ` ${ghostWords(10)}`, translation: ghostWords(26) } };

const languageOf = (prompt: FormPrompt): Language | undefined => (Object.keys(LANGUAGES) as Language[]).find((l) => LANGUAGES[l].speech === prompt.say?.lang);

/** What a typed answer is checked against, as a tense card checks it: the person asked, or θα, may be typed too or left out. */
function askedOf(prompt: FormPrompt): Asked {
  const language = languageOf(prompt);
  const lead = language && formLead(language, prompt.group);
  return { answers: prompt.answers, otherForms: prompt.otherForms ?? [], person: prompt.label, entry: prompt.headword, ...(lead ? { lead } : {}) };
}

/** `formNote` for a prompt in a known language. */
function noteOf(prompt: FormPrompt): string | undefined {
  const language = languageOf(prompt);
  return language && formNote(language, { tense: prompt.group, person: prompt.label, entry: prompt.headword, answers: prompt.answers });
}

/** The word (the focus), what's asked about it (small, as context), and the example sentence with a gap where the answer goes. */
function Question({ prompt, reveal, note }: { prompt: FormPrompt; reveal?: string; /** What to type, where it's more than the verb. */ note?: string }) {
  const c = useTheme();
  const sentenceLanguage = languageOf(prompt);
  // Which kind of form, then which one of it ("present", "yo (I)"): a pill each.
  const pills = formPills(sentenceLanguage, prompt);
  // The card's band already names the tense or case, so its pill is left out; the blank takes its color.
  const band = formBand(sentenceLanguage, prompt.group, prompt.label);
  const asked = band && pills[0] === taughtName(sentenceLanguage, prompt.group, prompt.label) ? pills.slice(1) : pills;
  const blank = band ? c.formInks[band.hue] : c.accent;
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
          <Text style={{ color: blank, textDecorationLine: 'underline' }}>{reveal ?? '___'}</Text>
          {` ${prompt.headword}`}
        </Text>
      ) : (
        <Text accessibilityLanguage={prompt.say?.lang} style={{ ...type.cardFront, color: c.text, textAlign: 'center' }}>{prompt.headword}</Text>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.s }}>
        {asked.map((text) => (
          <Block key={text} style={{ paddingHorizontal: space.m, paddingVertical: space.xs, borderRadius: radius.s, ...smooth, backgroundColor: c.fill }}>
            <Text style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{text}</Text>
          </Block>
        ))}
      </View>
      {note ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{note}</Text> : null}
      {prompt.sentence ? (
        <View style={{ alignItems: 'center', gap: space.xs, marginTop: space.l }}>
          {reveal && sentenceLanguage ? (
            <TapSentence language={sentenceLanguage} english={prompt.sentence.translation ?? ''} style={{ ...type.title, fontWeight: '600', color: c.text }} markStyle={{ color: blank, textDecorationLine: 'underline' }} center segments={[{ text: prompt.sentence.before, marked: false }, { text: reveal, marked: true }, { text: prompt.sentence.after, marked: false }]}>
              <Text accessibilityLanguage={prompt.say?.lang} style={{ ...type.title, fontWeight: '600', color: c.text, textAlign: 'center' }}>
                {prompt.sentence.before}
                <Text style={{ color: blank, textDecorationLine: 'underline' }}>{reveal}</Text>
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
              <Text style={{ color: blank, textDecorationLine: 'underline' }}>{reveal ?? '_____'}</Text>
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
      {prompt.meaning ? (
        <View style={{ minHeight: MIN_TAP, justifyContent: 'center', marginTop: space.m }}>
          {showMeaning
            ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{prompt.meaning}</Text>
            : <TextButton label="Show meaning" onPress={() => setShowMeaning(true)} />}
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
  const given = answered.verdict === 'wrong' ? formLabel(languageOf(answered.prompt), tenseGiven(answered.given, askedOf(answered.prompt))) : undefined;
  const reading = <AnswerReading reading={answerReading(answered.prompt.answers)} center />;
  // A typed miss, or one marked correct, is drawn against the answer (`AnswerCompare`); a picked one is named.
  const speech = answered.prompt.say?.lang;
  const compared = !picked && answered.verdict !== 'right' && !answered.fixed ? compareTense(answered.given, askedOf(answered.prompt), speech) : undefined;
  const others = compared ? compared.also : otherAnswers(answered.prompt.answers);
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
        <View style={{ alignItems: 'center' }}><Status tone="good">{compared ? 'Marked correct' : `Marked correct: ${answer}`}</Status></View>
        {compared ? <AnswerCompare compared={compared} speech={speech} /> : reading}
        <MarkCorrect marked onMark={onMark} />
        {grammar}
      </View>
    );
  }
  if (answered.fixed) {
    return (
      <View style={{ gap: space.s }}>
        <View style={{ alignItems: 'center' }}><Status tone="warn">{`Right on the second try: ${answer}`}</Status></View>
        {reading}
        <Help>{FIXED_NOTE}</Help>
        <MarkCorrect marked={false} onMark={onMark} />
        {grammar}
      </View>
    );
  }
  if (answered.verdict === 'almost') {
    return (
      <View style={{ gap: space.s }}>
        <View style={{ alignItems: 'center' }}><Status tone="warn">{compared ? 'Almost' : `Almost: ${answer}`}</Status></View>
        {compared ? <AnswerCompare compared={compared} speech={speech} /> : reading}
        <Help>Only an accent or a mark differs, and that can make it a different form.</Help>
        <MarkCorrect marked={false} onMark={onMark} />
        {grammar}
      </View>
    );
  }
  return (
    <View style={{ gap: space.s }}>
      <View style={{ alignItems: 'center' }}><Status tone="bad">{compared ? 'Not quite' : `Not quite. It's ${answer}.`}</Status></View>
      {compared ? <AnswerCompare compared={compared} speech={speech} /> : reading}
      {given ? <Help>{`${answered.given.trim()} is ${given}.`}</Help> : null}
      {others.length ? <Help>{`Also right: ${others.join(', ')}`}</Help> : null}
      {picked ? null : <MarkCorrect marked={false} onMark={onMark} />}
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
    const title = formPills(languageOf(a.prompt), a.prompt)[0];
    const section = sections.find((s) => s.title === title);
    if (section) section.rows.push(a); else sections.push({ title, rows: [a] });
  }
  return sections;
}

function Summary({ answered, notice }: { answered: Answered[]; notice?: string }) {
  return (
    <RoundCard right={answered.filter(isRight).length} asked={answered.length} what="right">
      {summarySections(answered).map(({ title, rows }) => (
        <RoundSection key={title} title={title} gap={0}>
          {rows.map((a, i) => <SummaryRow key={i} answered={a} title={title} first={!i} />)}
        </RoundSection>
      ))}
      {notice ? <Help>{notice}</Help> : null}
    </RoundCard>
  );
}

/** One answer: the word, under a form group ("present") which form of it was asked ("yo"), and the right one. */
function SummaryRow({ answered: a, title, first }: { answered: Answered; title: string; first: boolean }) {
  const c = useTheme();
  const right = isRight(a);
  const which = formPills(languageOf(a.prompt), a.prompt)[1];
  return (
    <View
      accessible
      accessibilityLabel={`${[a.prompt.headword, which, title].filter(Boolean).join(', ')}: ${a.prompt.answers[0]}. ${right ? 'Right' : a.given.trim() ? `Wrong, you answered “${a.given}”` : "Wrong, you didn't know it"}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 52, paddingVertical: space.s, borderTopWidth: first ? 0 : hairline, borderTopColor: c.border }}
    >
      <View style={{ width: 130 }}>
        <Text style={{ ...type.subhead, color: c.textSecondary }}>{a.prompt.headword}</Text>
        {which ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{which}</Text> : null}
      </View>
      <View style={{ flex: 1, gap: space.xs }}>
        <Text style={{ ...type.headline, color: c.text }}>{a.prompt.answers[0]}</Text>
        <AnswerReading reading={answerReading(a.prompt.answers)} />
        {a.counted ? <Text style={{ ...type.footnote, color: c.warning }}>{a.verdict === 'almost' ? 'Missed the accent, but marked right' : 'Marked correct'}</Text> : null}
        {!right ? <Text style={{ ...type.footnote, color: c.danger }}>{a.given.trim() ? `You answered “${a.given}”` : "You didn't know it"}</Text> : null}
      </View>
      <Icon name={right ? 'checkmark' : 'xmark'} size={18} color={right ? c.countDue : c.danger} weight="bold" />
    </View>
  );
}
