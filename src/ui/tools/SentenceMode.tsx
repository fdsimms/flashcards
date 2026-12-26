import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { failureText } from '../../core/failure';
import { headword } from '../../core/forms';
import { LANGUAGES } from '../../reader/languages';
import type { Language } from '../../reader/api';
import { studiedNoteIds } from '../../core/progress';
import { aspectOwnId, aspectSentences } from '../../tools/aspectExamples';
import { speakerForms } from '../../tools/frames';
import { tenseVerbOf } from '../../tools/tenseCards';
import { contrastKey, contrastSetsFor, contrastTitle, inScope, nextContrast, setsKnown, showSentence, type ContrastQuestion, type ContrastSet } from '../../tools/contrasts';
import type { Retries } from '../../tools/retry';
import { nothing } from '../../core/ghost';
import { Ghost, Real } from '../Ghost';
import { haptic } from '../haptics';
import { Chip, EmptyState, ErrorNote, Text } from '../kit';
import type { CardMotion } from '../SwipeCard';
import { space, type, usePaper } from '../theme';
import type { ToolScreenProps } from './index';
import { ContrastChoices, ContrastSentenceView, ContrastVerdict } from './ContrastParts';
import { CardSkeleton, PickSkeleton } from './CardSkeleton';
import { PickFooter, PracticeCard } from './PracticeCard';
import { ToolScreen, useAnswer, useAnswerReady } from './ToolScreen';
import { useRetries } from './useRetries';

/** How many keys back a sentence isn't asked again while there are others. */
const RECENT = 20;

/**
 * Where In a sentence was when another of Similar words' modes was picked, kept while the app runs:
 * coming back to it in the same language picks up the same question, set, tally and missed questions
 * still to come back, rather than starting over (the screen is unmounted while another mode shows).
 */
let left: {
  language: Language;
  only: string | undefined;
  question: ContrastQuestion | undefined;
  picked: number | undefined;
  tally: { right: number; missed: number };
  recent: string[];
  retries: Retries<ContrastQuestion | undefined>;
} | undefined;

/**
 * Similar words' In a sentence (MixupsTool.tsx), Which word fits' sentences (src/tools/contrasts.ts):
 * a sentence with a gap from the sets whose words are all studied (and, in Russian and Polish, the learner's own aspect
 * examples, aspectExamples.ts, under one chip), the set's words to pick from, and
 * the sentence filled in with the rule once one is picked. Chips above the card pick one set or all
 * of them. A miss comes back a few questions later (useRetries). The language and the header's menu
 * are Similar words'. Nothing here grades a card: the skill cards in Review are where a set is
 * scheduled (src/tools/skills.ts).
 */
export function SentenceMode({ tool, repo, language, onLanguage, menu }: Pick<ToolScreenProps, 'tool' | 'repo'> & {
  language: Language;
  onLanguage: (l: Language) => void;
  /** Similar words' modes, as ToolScreen's `menu`. */
  menu: React.ReactNode[];
}) {
  const c = usePaper();
  const [sets, setSets] = useState<ContrastSet[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  useEffect(() => {
    let live = true;
    setError(null);
    setSets(null);
    (async () => {
      const [notes, cards] = await Promise.all([repo.listNotes(), repo.listCards()]);
      // Studied: a card of the note that isn't suspended has been answered (`studiedNoteIds`).
      const studied = studiedNoteIds(cards);
      const known = notes.filter((n) => studied.has(n.id));
      // Then the learner's own aspect examples (Russian, Polish), a set of one sentence each, under one chip.
      const own = aspectSentences(language, known.flatMap((n) => tenseVerbOf(n) ?? []));
      if (live) setSets([...setsKnown(contrastSetsFor(language), known.map(headword)), ...own]);
    })().catch((e) => { if (live) setError(failureText(e, { what: "Couldn't read your decks.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, language, loads]);

  // Picked up from where it was left, in the same language (`left`).
  const [back] = useState(() => (left?.language === language ? left : undefined));
  const [only, setOnly] = useState<string | undefined>(back?.only);
  const scope = `${language}|${only ?? 'all'}`;
  const retries = useRetries<ContrastQuestion | undefined>(back?.retries);
  const recent = useRef<string[]>(back?.recent ?? []);
  const [question, setQuestion] = useState<ContrastQuestion | undefined>(back?.question);
  const [picked, setPicked] = useState<number | undefined>(back?.picked);
  const [tally, setTally] = useState(back?.tally ?? { right: 0, missed: 0 });
  // Kept on the way out, as it is then.
  const now = useRef({ language, only, question, picked, tally });
  now.current = { language, only, question, picked, tally };
  useEffect(() => () => { left = { ...now.current, recent: recent.current, retries: retries.kept() }; }, [retries]);
  const resuming = useRef(!!back?.question);
  const speech = useAnswer(repo, language);

  const ask = (from: ContrastSet[], current: ContrastQuestion | undefined) => {
    const draw = () => nextContrast(from, only, recent.current, speakerForms(), Math.random);
    const q = retries.next(scope, current && contrastKey(current), draw) ?? draw();
    if (q) recent.current = [...recent.current, contrastKey(q)].slice(-RECENT);
    setQuestion(q);
    setPicked(undefined);
  };
  // A new question whenever the sets load or the set chosen changes.
  useEffect(() => {
    if (only && sets && !sets.some((s) => inScope(s.id, only))) { setOnly(undefined); return; }
    if (!sets) return;
    // Coming back to the question left on screen, while its set is still there.
    if (resuming.current) {
      resuming.current = false;
      if (question && sets.some((s) => s.id === question.setId)) return;
    }
    ask(sets, undefined);
  }, [sets, scope]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = question && sets?.find((s) => s.id === question.setId);
  const shown = set && question ? showSentence(set, question.index, language) : undefined;
  useAnswerReady(speech, shown && { text: shown.filled });
  const answer = set && question ? set.sentences[question.index].answer : 0;

  const pick = (i: number) => {
    if (!question || picked !== undefined || !shown) return;
    setPicked(i);
    const right = i === answer;
    if (right) haptic.right();
    else {
      haptic.wrong();
      retries.missed(scope, contrastKey(question), question);
    }
    setTally((t) => (right ? { ...t, right: t.right + 1 } : { ...t, missed: t.missed + 1 }));
    speech.speakWhenQuiet({ text: shown.filled });
  };
  const next = () => { if (sets) ask(sets, question); };
  const motion = useRef<CardMotion | null>(null);
  const answered = picked !== undefined;
  const chips = useMemo(() => {
    const ownId = aspectOwnId(language);
    const written = (sets ?? []).filter((s) => !inScope(s.id, ownId));
    const own = written.length < (sets ?? []).length ? [{ id: ownId as string | undefined, label: 'Your examples' }] : [];
    return [{ id: undefined as string | undefined, label: 'All sets' }, ...written.map((s) => ({ id: s.id as string | undefined, label: contrastTitle(s) })), ...own];
  }, [sets, language]);

  // Until the sets studied are known, the language's own first one stands in for them.
  const likely = contrastSetsFor(language)[0];
  const sample = likely && showSentence(likely, 0, language);
  const loading = !error && !sets;
  const footer = set && question ? (
    <PickFooter answered={answered} onNext={() => { haptic.select(); next(); }}>
      <ContrastChoices key={contrastKey(question)} set={set} language={language} answer={answer} picked={picked} onPick={pick} />
    </PickFooter>
  ) : loading && likely ? (
    <PickSkeleton><ContrastChoices set={likely} language={language} answer={0} picked={undefined} onPick={nothing} /></PickSkeleton>
  ) : <View />;

  return (
    <ToolScreen
      tool={tool}
      language={language}
      onLanguage={(l: Language) => { setOnly(undefined); onLanguage(l); }}
      shown={false}
      onRandomize={next}
      onShow={() => {}}
      onMark={() => next()}
      fill
      footer={footer}
      menu={menu}
    >
      {!contrastSetsFor(language).length ? (
        <View style={{ padding: space.l }}>
          <EmptyState icon="text.bubble" title={`No ${LANGUAGES[language].name} sentences yet`} body="Choose By meaning, By ear or Your pairs in the menu." />
        </View>
      ) : error ? <View style={{ padding: space.l }}><ErrorNote message={error} onRetry={() => setLoads((n) => n + 1)} /></View> : !sets ? (
        <View style={{ flex: 1 }}>
          <Ghost quiet style={{ flexDirection: 'row', gap: space.s, paddingHorizontal: space.l, paddingVertical: space.s }}>
            <Real><Chip label="All sets" selected onPress={nothing} /></Real>
            {contrastSetsFor(language).slice(0, 3).map((s) => <Chip key={s.id} label={contrastTitle(s)} selected={false} onPress={nothing} />)}
          </Ghost>
          <CardSkeleton>{sample ? <ContrastSentenceView shown={sample} language={language} answered={false} /> : null}</CardSkeleton>
        </View>
      ) : !sets.length ? (
        <View style={{ padding: space.l }}>
          <EmptyState icon="text.bubble" title="No sets ready yet" body={`A set comes up here once you've studied all of its words: ${contrastSetsFor(language).map(contrastTitle).join(', ')}.`} />
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space.s, paddingHorizontal: space.l, paddingVertical: space.s }}>
            {chips.map((ch) => <Chip key={ch.id ?? 'all'} label={ch.label} selected={ch.id === only} onPress={() => { if (ch.id !== only) { haptic.select(); setOnly(ch.id); } }} />)}
          </ScrollView>
          {shown && question ? (
            <PracticeCard
              questionKey={`${contrastKey(question)}|${scope}`}
              cardKey={`${contrastKey(question)}|${scope}|${String(picked)}`}
              swipe={false}
              motion={motion}
              onMark={() => {}}
              front={(
                <View style={{ gap: space.l, alignItems: 'center' }}>
                  {tally.right + tally.missed ? (
                    <View style={{ flexDirection: 'row', gap: space.m }}>
                      <Text style={{ ...type.footnote, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{`${tally.right} right`}</Text>
                      <Text style={{ ...type.footnote, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{`${tally.missed} missed`}</Text>
                    </View>
                  ) : null}
                  <ContrastSentenceView
                    key={contrastKey(question)}
                    shown={shown}
                    language={language}
                    answered={answered}
                    verdict={answered ? <ContrastVerdict right={picked === answer} answer={shown.answer.word} /> : undefined}
                    missed={answered && picked !== answer ? set?.words[picked!] : undefined}
                  />
                </View>
              )}
            />
          ) : null}
        </View>
      )}
    </ToolScreen>
  );
}
