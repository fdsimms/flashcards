import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { PracticeRecord } from '../../core/forms';
import { grammarPoint } from '../../core/grammar';
import { knowItReason, pointPractice, POINT_PRACTICE_DAYS, practiceSince, suggestKnowIt } from '../../core/grammarPage';
import { formsPracticeDetail, practiceKinds, type GrammarAnswer } from '../../core/grammarDrills';
import { bookPage, caseOfPage, relatedPages } from '../../tools/grammarBook/book';
import { CLASSIFIER_PAGE } from '../../tools/grammarBook/counted';
import { GRAMMAR_STEPS } from '../../tools/skills';
import type { Note } from '../../core/types';
import { ApiError, type Api, type GrammarChoice, type GrammarExample, type GrammarPointPage, type GrammarSetting } from '../../reader/api';
import { canShuffleExamples, DEFAULT_MAX_PRACTICE, EXAMPLES_SHOWN, grammarChoiceOptions, seenLine } from '../../reader/grammar';
import { AskAboutPage } from '../grammarBook/AskAboutPage';
import { CaseUses, Endings, Governors } from '../grammarBook/CaseParts';
import { Classifiers } from '../grammarBook/ClassifierParts';
import { CompareWith } from '../grammarBook/CompareWith';
import { OtherLanguages, TenseOnYours, UnitLine, WhereYouSlipped } from '../grammarBook/PageParts';
import { UsesOnPage } from '../grammarBook/SmallWordParts';
import type { LearnersBook } from '../grammarBook/useBook';
import { GrammarExamples } from '../GrammarExamples';
import { GrammarNote } from './GrammarNote';
import { GrammarExplanation, type ExplanationGlossing } from './GrammarExplanation';
import { Button, ErrorNote, Group, HeaderAction, Help, NavRow, Screen, Section, SECTION_GAP, Segments, Text } from '../kit';
import { LanguageTitle } from '../LanguageLine';
import { SheetScroll } from '../SheetScroll';
import { GrammarCardState } from './GrammarCardState';
import { MakingCard } from '../MakingCard';
import { WrittenByClaude } from '../WrittenByClaude';
import { radius, space, type, usePaper, readable, smooth } from '../theme';

/**
 * A grammar point's page (docs/grammar.md, step 4): its choice, the explanation and related points
 * from the bundled catalog, the lines using it in texts read (from Read & Listen's server), and how
 * Forms practice has gone on its forms (on the phone), with a suggestion to mark it Know it when
 * that has gone well. Only a suggestion: nothing changes until the owner taps. The phone's data
 * comes through `practice` rather than the repo, which Read & Listen's code never imports
 * (tests/reader/noGrading.test.ts): it only reads, and keeps when Not yet was chosen.
 *
 * In a language with a grammar book it is one of the book's pages (`learner`, docs/grammar.md, "The grammar book"): a
 * case with its uses and its endings on the learner's words, a tense on one of their verbs, the last line they were
 * corrected on, and how their other languages do it. All of that is in the app, so the page opens with no `api`, without
 * what the server gives: the choice, lines from texts, the lesson and the drills.
 */
export function ReadGrammarPoint({ api, learner, glossing, practice: phone, id, dayStartsAtHour, practiceDeck, onPracticeForms, onDrill, onLesson, onOpenText }: {
  /** Read & Listen's server, null while it's off: only a page of a grammar book is opened then. */
  api: Api | null;
  /** What the grammar book shows of the learner, on a page of one. */
  learner?: LearnersBook;
  /** What a tapped word in the explanation does: play it, add it to the deck. */
  glossing: Omit<ExplanationGlossing, 'api'>;
  practice: {
    load: () => Promise<{ notes: Note[]; practice: PracticeRecord[]; dismissed: Record<string, string>; drills: GrammarAnswer[] }>;
    saveDismissed: (dismissed: Record<string, string>) => Promise<void>;
  };
  id: string;
  dayStartsAtHour: number;
  /** The language's deck, for practicing the point's forms; null when Read & Listen hasn't said. */
  practiceDeck: string | null;
  onPracticeForms: (deck: string, groups: string[]) => void;
  /** Opens a grammar drill on this point (the Practice tab's Grammar tool). */
  onDrill: (id: string) => void;
  /** Opens the point's lesson: example lines to hear, then a few questions (ReadGrammarLesson). */
  onLesson: (id: string) => void;
  /** Opens the text an example line came from. */
  onOpenText: (example: GrammarExample) => void;
}) {
  const c = usePaper();
  const router = useRouter();
  const point = grammarPoint(id);
  const [page, setPage] = useState<GrammarPointPage | null>(null);
  const [local, setLocal] = useState<{ notes: Note[]; practice: PracticeRecord[]; dismissed: Record<string, string>; drills: GrammarAnswer[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [choiceError, setChoiceError] = useState<string | null>(null);
  // Whether the choice was changed on this page, which is when "Texts written from now on will use this" shows.
  const [changed, setChanged] = useState(false);
  const [more, setMore] = useState<{ generation: number; list: GrammarExample[] } | null>(null);
  const [shuffling, setShuffling] = useState(false);
  const [shuffleError, setShuffleError] = useState<string | null>(null);
  const choosing = useRef(false);

  const load = useCallback(async () => {
    if (!api) return;
    setError(null);
    try {
      setPage(await api.grammarPoint(id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't load this grammar point.");
    }
  }, [api, id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { phone.load().then(setLocal); }, [phone]);

  const choose = async (state: GrammarSetting) => {
    if (!api || !page || choosing.current || page.state === state) return;
    choosing.current = true;
    const before = page;
    setChoiceError(null);
    // Taking a choice back leaves the card to say, which the server knows: read the page again.
    if (state !== 'unset') setPage({ ...page, state, default: false, choices: { ...page.choices, [id]: state } });
    try {
      await api.setGrammar(id, state);
      if (state === 'unset') await load();
      setChanged(true);
    } catch (e) {
      setPage(before);
      setChoiceError(e instanceof ApiError ? e.message : "Couldn't change that. Try again.");
    } finally {
      choosing.current = false;
    }
  };

  const shuffle = async () => {
    if (!api || shuffling) return;
    setShuffling(true);
    setShuffleError(null);
    try {
      const next = await api.grammarPoint(id, { examples: EXAMPLES_SHOWN, shuffle: Math.floor(Math.random() * 1e9) });
      setMore((m) => ({ generation: (m?.generation ?? 0) + 1, list: next.examples }));
    } catch (e) {
      setShuffleError(e instanceof ApiError ? e.message : "Couldn't get other examples. Try again.");
    } finally {
      setShuffling(false);
    }
  };

  const notYet = async () => {
    if (!local) return;
    const dismissed = { ...local.dismissed, [id]: new Date().toISOString() };
    await phone.saveDismissed(dismissed);
    setLocal({ ...local, dismissed });
  };

  if (!point) {
    return (
      <Screen title="Grammar">
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>
          <Help>This grammar point isn't in this version of the app. Update the app to see it.</Help>
        </ScrollView>
      </Screen>
    );
  }

  const now = new Date();
  const results = local && point.forms.length ? pointPractice(id, local.notes, local.practice, practiceSince(now, dayStartsAtHour)) : null;
  const suggestion = page && local
    ? suggestKnowIt({ state: page.state, pointId: id, notes: local.notes, practice: local.practice, now, dayStartsAtHour, dismissedAt: local.dismissed[id], drillAnswers: local.drills })
    : undefined;
  const seen = page ? seenLine(page.seen, page.state, now, dayStartsAtHour) : null;
  const maxPractice = page?.max_practice ?? DEFAULT_MAX_PRACTICE;
  const practicingCount = Object.values(page?.choices ?? {}).filter((s) => s === 'practice').length;
  const related = bookPage(id) ? relatedPages(id) : point.related.map((r) => grammarPoint(r)).filter((r) => r !== undefined);
  const ofCase = learner ? caseOfPage(id) : undefined;
  // A case's page opens with its uses, and the point's own text comes after its endings.
  const uses = ofCase && !ofCase.plural && ofCase.guide.uses?.length ? ofCase.guide : undefined;
  // The classifier page is the learner's own nouns, once they're read; without any it's the point's text.
  const classifiers = learner && id === CLASSIFIER_PAGE ? (learner.loaded ? (learner.counted.length ? 'theirs' : undefined) : 'loading') : undefined;
  const explanation = <GrammarExplanation language={point.language} explanation={point.explanation} page={point.written ? undefined : id} glossing={api ? { api, ...glossing } : undefined} />;
  const status = error ? <ErrorNote message={error} onRetry={load} /> : api && !page ? <MakingCard title="Loading the page" detail={learner ? 'Getting lines from your texts' : 'Getting the explanation and examples'} /> : null;
  const kinds = practiceKinds(point);
  const forms = kinds.includes('forms') && practiceDeck ? () => onPracticeForms(practiceDeck, point.forms) : undefined;
  const practice = [
    ...(api ? [{ icon: 'list.bullet' as const, label: 'Lesson', detail: 'Example lines to hear, then a few questions.', onPress: () => onLesson(id) }] : []),
    ...(api && kinds.includes('questions') ? [{ icon: 'questionmark.bubble' as const, label: 'Practice questions', detail: 'Name the grammar point in lines you read, and fill gaps.', onPress: () => onDrill(id) }] : []),
    ...(api && kinds.includes('contrast') ? [{ icon: 'arrow.left.arrow.right' as const, label: 'Which one fits?', detail: 'Choose between this word and similar ones.', onPress: () => onDrill(id) }] : []),
    ...(id === CLASSIFIER_PAGE ? [{ icon: 'number' as const, label: 'Practice counting', detail: 'A number with a noun and its classifier.', onPress: () => router.push({ pathname: '/tool', params: { id: 'counting', language: point.language } }) }] : []),
    ...(forms && !uses ? [{ icon: 'textformat' as const, label: 'Forms practice', detail: formsPracticeDetail(point.forms), onPress: forms }] : []),
  ];
  // A point with a card of its own comes back in Review; the rest are practiced from here, when wanted.
  const nextLine = GRAMMAR_STEPS.some((step) => step.point === id)
    ? 'This comes back in your reviews as a grammar card. Add grammar cards in Deck options, Skill cards.'
    : null;

  return (
    <Screen>
      <SheetScroll
        gap={SECTION_GAP}
        top={(
          <View style={{ gap: space.m }}>
            <LanguageTitle language={point.language}>{point.name}</LanguageTitle>
            {learner ? <UnitLine language={point.language} point={id} course={learner.course} read={learner.courseRead} /> : null}
            {page ? (
              <View style={{ gap: space.s }}>
                {page.has_card ? (
                  <GrammarCardState state={page.state} />
                ) : (
                  /* A point not set yet has no segment selected. */
                  <Segments<GrammarChoice | 'unset'>
                    options={grammarChoiceOptions(point.name, page.state, practicingCount, maxPractice)}
                    value={page.state}
                    onChange={(state) => { if (state !== 'unset') choose(state); }}
                  />
                )}
                {!page.has_card && page.state !== 'practice' && practicingCount >= maxPractice ? (
                  <Help>{`You're already practicing ${maxPractice} grammar points. Set one to Know it on the Grammar screen to practice this one.`}</Help>
                ) : changed ? (
                  <Help>Applies to texts written from now on.</Help>
                ) : null}
                {choiceError ? <ErrorNote message={choiceError} /> : null}
              </View>
            ) : null}
          </View>
        )}
      >
        {point.written ? <WrittenByClaude /> : null}
        {learner ? null : status}
        {suggestion && page && !page.has_card ? (
          <View style={{ backgroundColor: c.accentFill, borderRadius: radius.l, ...smooth, padding: space.l, gap: space.s }}>
            <Text style={{ ...type.headline, color: c.text }}>Set it to Know it?</Text>
            <Text style={{ ...type.subhead, color: c.text }}>{knowItReason(suggestion, page.seen.texts)}</Text>
            <View style={{ flexDirection: 'row', gap: space.m }}>
              <HeaderAction label="Know it" accessibilityLabel={`Set ${point.name} to Know it`} onPress={() => choose('normal')} />
              <HeaderAction label="Not yet" accessibilityLabel={`Not yet: keep ${point.name} as it is`} onPress={notYet} />
            </View>
          </View>
        ) : null}

        <View style={{ gap: space.l }}>
          {uses ? <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text }}>{point.note}</Text> : <GrammarNote point={point} onPlay={glossing.onPlayWord} />}
          {uses || classifiers ? null : explanation}
        </View>

        {learner && classifiers === 'theirs' ? <Classifiers language={point.language} nouns={learner.counted} onPlay={glossing.onPlayWord} /> : null}
        {learner ? <UsesOnPage page={id} language={point.language} onPlay={glossing.onPlayWord} /> : null}
        {uses ? <CaseUses language={point.language} guide={uses} onPlay={glossing.onPlayWord} /> : null}
        {learner && ofCase ? <Endings language={point.language} guide={ofCase.guide} plural={ofCase.plural} words={learner.words} loaded={learner.loaded} /> : null}
        {ofCase && !ofCase.plural ? <Governors language={point.language} of={ofCase.guide.case} title="Words it comes after" onPlay={glossing.onPlayWord} /> : null}
        {uses ? <Section title="More about it"><View style={{ gap: space.l }}>{explanation}</View></Section> : null}
        {learner ? point.forms.map((tense) => <TenseOnYours key={tense} language={point.language} tense={tense} notes={learner.notes} studied={learner.studied} />) : null}
        {learner ? <WhereYouSlipped language={point.language} point={id} /> : null}
        {learner ? <OtherLanguages page={id} languages={learner.languages} readerOn={!!api} /> : null}

        <CompareWith pages={related} choices={page?.choices} />

        {practice.length || (uses && forms) ? (
          <Section title="Practice">
            {uses && forms ? <Button label={`Practice the ${uses.case}`} onPress={forms} /> : null}
            {practice.length ? (
              <Group>
                {practice.map((p, i) => (
                  <NavRow key={p.label} first={i === 0} icon={{ name: p.icon }} label={p.label} detail={p.detail} onPress={p.onPress} />
                ))}
              </Group>
            ) : null}
            {nextLine ? <Help>{nextLine}</Help> : null}
          </Section>
        ) : null}

        {learner ? status : null}
        {page ? (
          <Section title="In your texts">
            {seen ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{seen}</Text> : null}
            <GrammarExamples
              language={point.language}
              examples={(more?.list ?? page.examples).map((e) => ({ line: e.line, english: e.english, words: e.words, source: { title: e.title, onOpen: () => onOpenText(e) } }))}
              generation={more?.generation ?? 0}
              action={canShuffleExamples(page.seen, (more?.list ?? page.examples).length) ? { label: 'Shuffle', onPress: shuffle, busy: shuffling } : undefined}
            />
            {shuffleError ? <ErrorNote message={shuffleError} /> : null}
          </Section>
        ) : null}

        {results ? (
          <Section title="In Forms practice">
            <View style={{ gap: space.m }}>
              {results.answers ? (
                <>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.s }}>
                    <Text style={{ ...type.title, color: c.text, fontVariant: ['tabular-nums'] }}>{`${results.right} of ${results.answers}`}</Text>
                    <Text style={{ ...type.subhead, color: c.textSecondary }}>{`right in the last ${POINT_PRACTICE_DAYS} days`}</Text>
                  </View>
                  {results.missed.length ? (
                    <View style={{ gap: space.xs }}>
                      <Text style={{ ...type.subhead, color: c.textSecondary }}>Missed most:</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
                        {results.missed.map((m) => (
                          <View key={m} style={{ backgroundColor: c.fill, borderRadius: radius.pill, paddingHorizontal: space.m, paddingVertical: space.xs }}>
                            <Text style={{ ...type.footnote, color: c.text }}>{m}</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  ) : null}
                </>
              ) : (
                <Help>{`No Forms practice on these forms in the last ${POINT_PRACTICE_DAYS} days.`}</Help>
              )}
            </View>
          </Section>
        ) : null}
        {api && learner ? <AskAboutPage api={api} page={point} /> : null}
      </SheetScroll>
    </Screen>
  );
}
