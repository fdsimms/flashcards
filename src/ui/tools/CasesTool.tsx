import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { failureText } from '../../core/failure';
import type { Note } from '../../core/types';
import { LANGUAGES } from '../../reader/languages';
import { studiedNoteIds } from '../../core/progress';
import { FIXED_NOTE, nudgeFor, settle } from '../../core/secondTry';
import { RetryNote, useSecondTry } from '../useSecondTry';
import { CASE_LANGUAGES, caseName, caseNouns, casePatterns, caseRows, caseRule, checkCaseForm, drawGovernor, governorId, governorNote, inDeck, languageDeck, nounFor, type CaseNoun, type GovernedCase, type Governor } from '../../tools/cases';
import { useApp } from '../AppContext';
import { AnswerChoice, useChoiceGap } from '../AnswerChoice';
import { ghostWords, nothing } from '../../core/ghost';
import { Real, Waiting } from '../Ghost';
import { haptic } from '../haptics';
import { MarkCorrect } from '../MarkCorrect';
import { ErrorNote, Field, Help, NavRow, Group, Text, TextButton } from '../kit';
import type { CardMotion } from '../SwipeCard';
import { space, type, usePaper, useTheme } from '../theme';
import type { ToolScreenProps } from './index';
import { CardSkeleton, PickSkeleton } from './CardSkeleton';
import { FootButton, PickFooter, PracticeCard } from './PracticeCard';
import { RuleLine, Status, ToolScreen, useAnswer, useAnswerReady, useToolLanguage } from './ToolScreen';
import { useMarks } from './useMarks';

type Step = 'case' | 'form' | 'done';

interface Question {
  governor: Governor;
  /** The noun step 2 puts in the case, or none when no studied noun has that case listed. */
  noun?: CaseNoun;
}

/**
 * Which case (src/tools/cases.ts), as Review's card (PracticeCard.tsx): the case after a preposition or
 * verb, picked from the language's cases (footer buttons, each with a cue), then a studied noun typed in it
 * under the word, in the card. A word missing from the deck is offered to
 * the note editor, where saving is the approval. Nothing here grades a card.
 */
export function CasesTool({ tool, repo, params }: ToolScreenProps) {
  const c = usePaper();
  const { openNoteEditor } = useApp();
  const [language, setLanguage] = useToolLanguage(tool, params.language);
  const cases = CASE_LANGUAGES[language];
  const marks = useMarks('cases', language);
  const answer = useAnswer(repo, language);

  const [deck, setDeck] = useState<{ notes: Note[]; studied: Set<string> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  useEffect(() => {
    let live = true;
    setError(null);
    (async () => {
      const [notes, cards] = await Promise.all([repo.listNotes(), repo.listCards()]);
      const studied = studiedNoteIds(cards);
      if (live) setDeck({ notes, studied });
    })().catch((e) => { if (live) setError(failureText(e, { what: "Couldn't read your decks.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, loads]);
  const nouns = useMemo(() => (deck ? caseNouns(deck.notes, deck.studied, language) : []), [deck, language]);

  const [question, setQuestion] = useState<Question | undefined>();
  const [step, setStep] = useState<Step>('case');
  const [picked, setPicked] = useState<GovernedCase | null | undefined>(undefined);
  const [typed, setTyped] = useState('');
  const [verdict, setVerdict] = useState<ReturnType<typeof checkCaseForm> | undefined>();
  const [marked, setMarked] = useState(false);
  const [fixed, setFixed] = useState(false);
  const retry = useSecondTry();
  const previous = useRef<string | undefined>(undefined);

  const ask = () => {
    if (!cases) return;
    const governor = marks.pick(() => drawGovernor(cases, previous.current), casePatterns, governorId);
    previous.current = governorId(governor);
    answer.hide();
    setQuestion({ governor, noun: nounFor(governor, nouns) });
    setStep('case');
    setPicked(undefined);
    setTyped('');
    setVerdict(undefined);
    setMarked(false);
    setFixed(false);
    retry.clear();
  };
  // A new question once the deck is read, and whenever the language changes.
  useEffect(() => { if (deck) ask(); }, [deck, language]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickCase = (choice: GovernedCase | null) => {
    if (!question || step !== 'case') return;
    const right = choice === question.governor.case;
    if (right) haptic.right(); else haptic.wrong();
    marks.mark(casePatterns(question.governor), right);
    setPicked(choice);
    setStep(question.noun ? 'form' : 'done');
    if (!question.noun) answer.speak({ text: question.governor.word });
  };
  const check = (sent = typed, show = false) => {
    const noun = question?.noun;
    if (!question || !noun || step !== 'form' || !sent.trim()) return;
    const found = checkCaseForm(sent, question.governor, noun);
    const answers = noun.forms[question.governor.case] ?? [];
    const others = Object.values(noun.forms).flatMap((forms) => forms ?? []).filter((f) => !answers.includes(f));
    if (!show && retry.hold(sent, nudgeFor(sent, found, answers, others, language))) return;
    const { verdict: v, fixed: second } = settle(retry.tried, sent, found);
    setFixed(!!second);
    if (v === 'right') haptic.right(); else haptic.wrong();
    marks.mark([`form:${question.governor.case}`], v === 'right', true);
    setVerdict(v);
    setStep('done');
    answer.speak({ text: `${question.governor.word} ${noun.forms[question.governor.case]![0]}` });
  };
  const skip = () => { setStep('done'); };

  const g = question?.governor;
  const noun = question?.noun;
  const form = g && noun ? noun.forms[g.case]![0] : undefined;
  // What's said once it's answered: the governor with its noun, or alone without one.
  useAnswerReady(answer, g && { text: form ? `${g.word} ${form}` : g.word });
  const missing = g && deck && !inDeck(g, deck.notes, language);
  const target = deck ? languageDeck(deck.notes, language) : undefined;
  const addToDeck = () => {
    if (!g || !cases) return;
    const { fields, tags } = governorNote(cases, g, LANGUAGES[language].name.toLowerCase());
    // Saving in the editor is the approval; the deck is read again after, so the row goes away.
    openNoteEditor({ deck: target ?? null, model: 'Omnilanguage', fields, tags }, (result) => { if (result) setLoads((n) => n + 1); });
  };

  const motion = useRef<CardMotion | null>(null);
  const ready = !error && !!deck && !!g && !!cases;

  let front: React.ReactNode;
  let back: React.ReactNode;
  let footer: React.ReactNode = <View />;
  if (ready) {
    front = (
      <GovernorPrompt kind={g.kind === 'verb' ? 'Verb' : g.kind === 'phrase' ? 'Phrase' : 'Preposition'} word={g.word} speech={LANGUAGES[language].speech} meaning={g.meaning} sense={g.sense} asking={step === 'case'} />
    );
    back = step === 'case' ? undefined : (
      <View style={{ gap: space.m }}>
        <View style={{ alignItems: 'center' }}>
          {picked === g.case
            ? <Status tone="good">{`${caseName(g.case)}.`}</Status>
            : <Status tone="bad">{`${picked ? 'Incorrect. ' : ''}It's the ${g.case}.`}</Status>}
        </View>
        {noun ? (
          <View style={{ gap: space.s }}>
            <View style={{ alignItems: 'center', gap: 2 }}>
              <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.title, fontWeight: '600', color: c.text }}>
                {`${g.word} `}
                {step === 'done' ? <Text style={{ color: c.accent }}>{form}</Text> : <Text style={{ color: c.accent }}>_____</Text>}
              </Text>
              <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.subhead, color: c.textSecondary }}>{noun.headword}</Text>
              <Text style={{ ...type.subhead, color: c.textSecondary }}>{noun.meaning}</Text>
            </View>
            <Field
              key={governorId(g)}
              label="Your answer"
              value={typed}
              onChangeText={setTyped}
              locked={step === 'done'}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              autoFocus
              returnKeyType="done"
              keyboardLanguage={LANGUAGES[language].speech}
              // The keyboard stays up over the answer (the owner's choice, 30 December 2026), and Return then goes on.
              submitBehavior="submit"
              onSubmitEditing={() => (step === 'done' ? ask() : check())}
              tone={step !== 'done' || verdict === undefined ? undefined : marked || verdict === 'right' ? 'good' : fixed ? 'near' : 'bad'}
              warn={step === 'form' && !!retry.tried}
              marking={step === 'form' && retry.tried?.nudge === 'mark'}
            />
            {step === 'done' && verdict ? (
              <View style={{ alignItems: 'center' }}>
                {marked
                  ? <Status tone="good">{`Marked correct: ${form}`}</Status>
                  : verdict === 'right'
                    ? <Status tone="good">Right.</Status>
                    : fixed
                    ? <Status tone="warn">{`Right on the second try: ${form}`}</Status>
                    : <Status tone="bad">{`${verdict === 'almost' ? 'Almost' : 'Not quite'}. It's ${form}.`}</Status>}
              </View>
            ) : null}
            {fixed && !marked ? <Help>{FIXED_NOTE}</Help> : null}
            {step === 'done' && verdict && verdict !== 'right' ? (
              <MarkCorrect marked={marked} onMark={(correct) => { marks.markCorrect([`form:${g!.case}`], correct); setMarked(correct); }} />
            ) : null}
          </View>
        ) : null}
        {step === 'done' ? (
          <View style={{ gap: space.s }}>
            <RuleLine rule={caseRule(cases, g)} />
            {!noun ? (
              <Help>{`None of your ${LANGUAGES[language].name} nouns have their ${g.case} filled in yet. Add it to a noun's Forms field to practice it here.`}</Help>
            ) : null}
          </View>
        ) : null}
        {step === 'done' && missing ? (
          <Group>
            <NavRow
              first
              label={`Add ${g.entry ?? g.word} to your deck`}
              detail={target ? `It isn't in ${target.split('::').pop()} yet.` : `You have no ${LANGUAGES[language].name} deck yet: pick one in the editor.`}
              onPress={addToDeck}
            />
          </Group>
        ) : null}
      </View>
    );
    footer = step === 'case' ? (
      <PickFooter answered={false} onNext={ask} giveUp={{ label: "I don't know", onPress: () => pickCase(null) }}>
        <CaseChoices cases={cases.cases} onChoose={pickCase} />
      </PickFooter>
    ) : step === 'form' ? (
      <View style={{ gap: space.s }}>
        {retry.tried ? <RetryNote tried={retry.tried} language={language} /> : null}
        <View style={{ flexDirection: 'row', gap: space.s }}>
          {/* Skip marks nothing, so on a second try it gives way to Show answer, which counts the first. */}
          {retry.tried
            ? <FootButton variant="secondary" label="Show answer" style={{ flex: 1 }} onPress={() => check(retry.tried!.given, true)} />
            : <FootButton variant="secondary" label="Skip" style={{ flex: 1 }} onPress={skip} />}
          <FootButton label="Check" style={{ flex: 1 }} onPress={() => check()} disabled={!typed.trim() || typed.trim() === retry.tried?.given} />
        </View>
      </View>
    ) : <FootButton label="Next" onPress={ask} />;
  } else if (!error && cases) {
    footer = <PickSkeleton giveUp="I don't know"><Waiting><CaseChoices cases={cases.cases} onChoose={nothing} /></Waiting></PickSkeleton>;
  }

  return (
    <ToolScreen
      tool={tool}
      language={language}
      onLanguage={setLanguage}
      shown={false}
      onRandomize={ask}
      onShow={() => pickCase(null)}
      onMark={() => ask()}
      fill
      footer={footer}
    >
      {error ? <View style={{ padding: space.l }}><ErrorNote message={error} onRetry={() => setLoads((n) => n + 1)} /></View> : !ready ? (
        <CardSkeleton><GovernorPrompt kind="Preposition" word={ghostWords(5)} meaning="" asking /></CardSkeleton>
      ) : (
        <PracticeCard
          questionKey={governorId(g)}
          cardKey={`${governorId(g)}|${step}`}
          swipe={false}
          unfinished={step !== 'done'}
          motion={motion}
          onMark={() => {}}
          onPlay={step === 'done' ? () => answer.speak({ text: form ? `${g.word} ${form}` : g.word }) : undefined}
          speech={LANGUAGES[language].speech}
          front={front}
          back={back}
        />
      )}
    </ToolScreen>
  );
}

/** The word asked about, over its meaning (behind a tap, so it doesn't give away the word's own card) and the question. */
function GovernorPrompt({ kind, word, speech, meaning, sense, asking }: { kind: string; word: string; speech?: string; meaning: string; sense?: string; asking: boolean }) {
  const c = useTheme();
  const [shownFor, setShownFor] = useState<string>();
  const shown = shownFor === `${word} ${sense}`;
  return (
    <View style={{ alignItems: 'center', gap: space.xs }}>
      <Text style={{ ...type.overline, color: c.textSecondary }}>{kind}</Text>
      <Text selectable accessibilityLanguage={speech} maxFontSizeMultiplier={1.5} style={{ ...type.cardFront, fontSize: 44, color: c.text, textAlign: 'center' }}>{word}</Text>
      {sense ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{sense}</Text> : null}
      {shown
        ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{meaning}</Text>
        : <Real><TextButton small label="Show meaning" onPress={() => setShownFor(`${word} ${sense}`)} /></Real>}
      {asking ? <Real><Text style={{ ...type.body, color: c.text, marginTop: space.s }}>Which case does it take?</Text></Real> : null}
    </View>
  );
}

/** The language's cases to choose from: each a name over a short cue, in rows of at most three. */
function CaseChoices({ cases, onChoose }: { cases: GovernedCase[]; onChoose: (k: GovernedCase) => void }) {
  const gap = useChoiceGap();
  let from = 0;
  return (
    <View style={{ gap }}>
      {caseRows(cases.length).map((n, r) => {
        const row = cases.slice(from, from + n);
        from += n;
        return (
          <View key={r} style={{ flexDirection: 'row', gap }}>
            {row.map((k) => (
              <AnswerChoice key={k} layout="grid" state="open" onPress={() => onChoose(k)} label={caseName(k)} labelStyle={{ ...type.headline, fontSize: 16 }} style={{ flex: 1 }} />
            ))}
          </View>
        );
      })}
    </View>
  );
}
