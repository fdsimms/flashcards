import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { keyboardPadding, useKeyboardInset } from './useKeyboardInset';
import { useKeyboardScroll } from './useKeyboardScroll';
import { useReservedKeyboard } from './useReservedKeyboard';
import { answerReading, cleanAnswer, type Verdict } from '../core/forms';
import { studyDayKey } from '../core/day';
import { settle, type Tried } from '../core/secondTry';
import { RetryNote, useSecondTry } from './useSecondTry';
import { failureText } from '../core/failure';
import { ghostWords, nothing } from '../core/ghost';
import { compareTypedAnswer } from '../core/typedCompare';
import type { Repo } from '../db/repo';
import { LANGUAGES } from '../reader/languages';
import { formAsked } from '../tools/adjectiveRows';
import { formBase, helperNote } from '../tools/formAsk';
import { checkTense, leadInAnswer, tenseNudge } from '../tools/tenseCards';
import { lessonBand } from '../tools/formBand';
import { isAdjectives, isPhrases, lessonKind, lineKey } from '../tools/lessonKeys';
import { phraseBase } from '../tools/phraseGroups';
import { phraseMiss } from '../tools/phraseLessons';
import { keepDrillMarks, keepDrillRight, keepDrillRound } from '../tools/drillRoundStorage';
import { lessonRound, type LessonAnswer } from '../tools/lessonReview';
import { drillStep } from '../tools/skills';
import { FormBand } from './FormBand';
import type { Language } from '../reader/api';
import { afterMixed, cellAsk, fillPages, groupLesson, mixedPrompts, SHOWN_OF_ONE, type FillPage, type GroupLesson, type MixedPrompt } from '../tools/conjugationTables';
import { groupMiss } from '../tools/groupMiss';
import { verbGroup, type VerbGroup } from '../tools/verbGroups';
import { groupTitle, modelVerb, tableLead, tableShape, tableTitle, wholeEndings, type TableVerb } from '../tools/verbTables';
import { groupKey, studiedVerbs, teachingIn, type Teaching } from '../tools/verbTeaching';
import type { ExplanationGlossing } from './reader/GrammarExplanation';
import { ColumnHeads, usePersonWidth } from './ConjugationTable';
import { Form, Ghost, Unread } from './Ghost';
import { haptic } from './haptics';
import { Button, EmptyState, ErrorNote, Field, Help, Loading, PageTitle, ProgressBar, Screen, Text, TextButton, TextInput, toneLook } from './kit';
import { MarkBox } from './MarkBox';
import { SheetScroll, SheetSkeleton, sheetFooter } from './SheetScroll';
import type { CardMotion } from './SwipeCard';
import { radius, readable, smooth, space, type, usePaper } from './theme';
import { FootButton, PickFooter, PracticeCard } from './tools/PracticeCard';
import { AnswerRow, RoundCard, RoundSection } from './tools/RoundResults';
import { Status } from './tools/ToolScreen';
import { Parts, useComparisonStyle } from './TypedDiff';
import { useHeaderInset } from './useHeaderInset';
import type { LessonCard } from './useConjugationGate';
import { LessonTitle, VerbGroupLesson } from './VerbLesson';

/** Sample rows for a tense of one form while the deck's verbs are read: how many it has isn't known yet. */
const GHOST_ROWS = 3;

/**
 * A verb group's practice (conjugationTables.ts): a verb of the deck's filled in, then forms of the group in mixed order with
 * the groups known already. Finishing lets the cards that ask it go on, and takes every mixed form typed right: one missed comes
 * back, and a cell missed in the table is among them. A kind of noun's in one case is the same, and a kind of adjective's, and so is a
 * case's articles or adjectives, practiced with phrases of the deck's words.
 */
export function ConjugationPractice({ repo, language, tense, group: id, deck, card, lessonFirst, onDone }: {
  repo: Repo;
  language: Language;
  tense: string;
  /** The group's id (verbGroups.ts). */
  group: string;
  deck: string;
  /** The Review card that waited for this practice and counts it as its review (lessonReview.ts): Finish goes back to it. */
  card?: LessonCard;
  /** Opened by picking the group in Practice forms: its lesson comes before the practice, and it isn't today's one new table (tableHolds.ts), which Review still brings. */
  lessonFirst?: { glossing?: ExplanationGlossing };
  onDone: () => void;
}) {
  const paper = usePaper();
  const group = verbGroup(language, tense, id);
  const [lesson, setLesson] = useState<GroupLesson | null>();
  const [prompts, setPrompts] = useState<MixedPrompt[]>([]);
  // The tables come first, then `prompts`, then the end.
  const [step, setStep] = useState(0);
  const missed = useRef(new Set<string>());
  // The deck's words and the first answer to each mixed prompt, for the card's results.
  const teaching = useRef<Teaching | null>(null);
  const answers = useRef<LessonAnswer[]>([]);
  const [reading, setReading] = useState(!!lessonFirst);
  const [error, setError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  useEffect(() => {
    let live = true;
    setError(null);
    Promise.all([repo.listNotes(), repo.listCards(deck), repo.formTablesDone()])
      .then(([notes, cards, done]) => {
        if (!live) return;
        const t = teachingIn(language, studiedVerbs(notes, cards, deck), done);
        teaching.current = t;
        setLesson((group && groupLesson(t, tense, group)) ?? null);
        missed.current = new Set();
        answers.current = [];
      })
      .catch((e) => { if (live) setError(failureText(e, { what: "Couldn't load this deck's words.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, deck, language, tense, group, loads]);

  // A group practiced for the first time is today's one new table of its kind (tableHolds.ts); practicing one again isn't.
  const save = async (practiced: VerbGroup) => {
    const key = groupKey(language, tense, practiced);
    const [done, collection] = await Promise.all([repo.formTablesDone(), repo.collectionSettings()]);
    if (!lessonFirst && !done.includes(key)) await repo.saveFormTableDay(lessonKind(tense), studyDayKey(new Date(), collection.dayStartsAtHour));
    await repo.saveFormTableDone(key);
    const step = card && drillStep(card.stepId);
    if (!card || !step) return;
    const now = new Date();
    const kept = lessonRound(language, tense, step, answers.current, (noteId) => teaching.current?.verb(noteId), now);
    for (const record of kept.records) await repo.addPractice(record);
    keepDrillRound(card.cardId, studyDayKey(now, collection.dayStartsAtHour), card.stepId, kept.round);
    keepDrillRight(card.cardId, kept.right);
    keepDrillMarks(card.cardId, kept.marks);
  };
  const finish = () => {
    if (!group) return;
    save(group)
      .then(() => { if (card) onDone(); else setStep((n) => n + 1); })
      .catch((e) => setError(failureText(e, { what: "Couldn't save that you practiced this.", next: 'Try again.' })));
  };

  const title = 'Practice the forms';
  // Kept here rather than in a table, so the next verb's table isn't held back a frame while it's measured again.
  const header = useHeaderInset();
  // The tense says which people the table has rows for, so only the verb is still missing.
  const shape = tableShape(language, tense);
  const phrases = isPhrases(tense);
  if (lesson === undefined && group && shape && !error) {
    if (reading) {
      const sample = { tense, group, shape, beside: [], besideGroups: [], shown: phrases ? [] : group.models.slice(0, shape.rows.length > 1 ? 1 : SHOWN_OF_ONE).map((_, n) => modelVerb(language, tense, group, n)), fill: [], verbs: [], known: [], ...(phrases ? { cases: [phraseBase(language), id] } : {}) };
      return (
        <Screen title="Lesson" largeTitle={false} {...sheetFooter(paper, <Ghost quiet><Button label={title} onPress={nothing} /></Ghost>)}>
          <SheetSkeleton><VerbGroupLesson language={language} lesson={sample} /></SheetSkeleton>
        </Screen>
      );
    }
    const base = formBase(language, tense);
    const note = helperNote(language, tense);
    const verb = (n: number): TableVerb => ({ noteId: String(n), entry: ghostWords(7, language), meaning: ghostWords(12), cells: {}, forms: [], ...(base ? { base: { name: base.name, form: ghostWords(8, language) } } : {}), ...(note ? { note } : {}) });
    const [page] = fillPages({ shape, fill: Array.from({ length: GHOST_ROWS }, (_, n) => verb(n)) });
    return <FillTable key="loading" loading header={header} title={title} bar={<ProgressBar value={1 / 3} />} language={language} tense={tense} group={group} page={page} last={false} onNext={nothing} />;
  }
  if (!lesson) {
    return (
      <Screen title={title} largeTitle={false}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>
          {lesson === null
            ? <EmptyState icon="textformat" {...(phrases ? NO_PHRASES : isAdjectives(tense) ? NO_ADJECTIVES : lessonKind(tense) === 'noun' ? NO_NOUNS : NO_VERBS)} />
            : <Loading error={error} onRetry={() => setLoads((n) => n + 1)} />}
        </ScrollView>
      </Screen>
    );
  }
  if (reading) {
    return (
      <Screen title="Lesson" largeTitle={false} {...sheetFooter(paper, <Button label={title} onPress={() => setReading(false)} />)}>
        <SheetScroll><VerbGroupLesson language={language} lesson={lesson} glossing={lessonFirst?.glossing} /></SheetScroll>
      </Screen>
    );
  }
  const pages = fillPages(lesson);
  // The bar's three parts: the tables, the mixed forms, the end.
  const progress = step < pages.length ? (step + 1) / (pages.length * 3) : step === pages.length ? 2 / 3 : 1;
  const bar = <ProgressBar value={progress} />;
  if (step < pages.length) {
    return <FillTable key={step} header={header} title={title} bar={bar} language={language} tense={tense} group={lesson.group} page={pages[step]} last={step === pages.length - 1} onNext={(keys) => {
      for (const key of keys) missed.current.add(key);
      if (step === pages.length - 1) setPrompts(mixedPrompts(language, lesson, missed.current));
      setStep(step + 1);
    }} />;
  }
  if (step === pages.length) return <Mixed title={title} bar={bar} language={language} tense={tense} prompts={prompts} error={error} onAnswer={(answer) => { answers.current.push(answer); }} onFinish={finish} />;
  // Each question's first answer: what's typed right when it comes back doesn't change the score.
  const results = answers.current.map((a, i) => ({ ...a, key: i, right: a.verdict === 'right' }));
  const right = results.filter((r) => r.right);
  const sections = [{ title: 'Missed', rows: results.filter((r) => !r.right) }, { title: 'Right', rows: right }];
  return (
    <Screen title={title} largeTitle={false} footer={(
      <View style={{ gap: space.m }}>
        <FootButton label="Done" onPress={onDone} />
        <FootButton variant="secondary" label="Practice again" onPress={() => { missed.current = new Set(); answers.current = []; setStep(0); }} />
      </View>
    )}>
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
        <View style={{ ...readable, paddingHorizontal: space.l, paddingVertical: space.s }}>{bar}</View>
        <RoundCard right={right.length} asked={results.length} what="right first time">
          {sections.map((section) => (section.rows.length ? (
            <RoundSection key={section.title} title={section.title} gap={0}>
              {section.rows.map(({ key, prompt, given, right: typedRight }, i) => (
                <AnswerRow key={key} word={prompt.verb.entry} which={prompt.person} asked={[prompt.verb.entry, prompt.person].filter(Boolean).join(', ')} answer={prompt.asked.answers[0]} reading={answerReading(prompt.asked.answers)} right={typedRight} given={given} first={!i} />
              ))}
            </RoundSection>
          ) : null))}
        </RoundCard>
      </View>
    </Screen>
  );
}

const NO_VERBS = { title: 'No verbs to practice', body: "Practice needs a verb of this kind you've studied in this deck, with its forms filled in." };
const NO_NOUNS = { title: 'No nouns to practice', body: "Practice needs a noun of this kind you've studied in this deck, with its forms filled in." };
const NO_ADJECTIVES = { title: 'No adjectives to practice', body: "Practice needs an adjective of this kind you've studied in this deck, with its forms filled in." };
const NO_PHRASES = { title: 'No phrases to practice', body: "Practice needs nouns and adjectives you've studied in this deck, with their forms filled in." };

interface Cell { text: string; verdict?: Verdict; tried?: Tried }

/**
 * One verb's table (or a row for each of a few verbs, in a tense of one form), filled in in any order. Return checks a field and goes to the next unchecked one; leaving a field
 * any other way checks nothing, since a stray tap marked a half-typed form wrong. The verb stays put above the table,
 * which scrolls under it: the keyboard scrolls a lower field into view, and took the verb with it. The keyboard stays up
 * once the fields are checked (the owner's choice, 30 December 2026), so the screen is padded to keep the button above it.
 */
function FillTable({ loading = false, header, title, bar, language, tense, group, page, last, onNext }: { /** The page's verbs are only samples. */ loading?: boolean; header: ReturnType<typeof useHeaderInset>; title: string; bar: React.ReactNode; language: Language; tense: string; group: VerbGroup; page: FillPage; last: boolean; /** The cells not typed right (`cellKey`). */ onNext: (missed: string[]) => void }) {
  const c = usePaper();
  const personWidth = usePersonWidth();
  const { verb } = page;
  const all = page.rows.flatMap((r) => r.cells);
  const keys = all.map((x) => x.key);
  const lead = tableLead(language, tense);
  const [cells, setCells] = useState<Record<string, Cell>>({});
  const fields = useRef<Record<string, TextInputInstance | null>>({});
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const scroll = useKeyboardScroll();
  const at = (key: string): Cell => cells[key] ?? { text: '' };
  // A near miss is held for a second try the first time; after that the field is marked as it stands.
  const marked = (key: string, cell: Cell): Cell => {
    const of = all.find((x) => x.key === key)!;
    const asked = cellAsk(language, tense, of.verb, of.label);
    const verdict = checkTense(cell.text, asked);
    const nudge = cell.tried ? undefined : tenseNudge(cell.text, asked, verdict, language);
    return nudge ? { ...cell, tried: { given: cell.text, nudge } } : { ...cell, verdict };
  };
  /** True when the field stays open for another try. */
  const check = (key: string): boolean => {
    const cell = at(key);
    if (cell.verdict || !cell.text.trim()) return false;
    // Leaving a held field as it was isn't the second try.
    if (cell.tried && cleanAnswer(cell.text) === cleanAnswer(cell.tried.given)) return false;
    const next = marked(key, cell);
    if (next.verdict && next.verdict !== 'wrong') haptic.right(); else haptic.wrong();
    setCells((prev) => ({ ...prev, [key]: next }));
    return !next.verdict;
  };
  const checked = keys.every((k) => at(k).verdict);
  const band = lessonBand(language, tense, group.id);
  const filled = (k: string) => !!at(k).text.trim();
  const toCheck = keys.filter((k) => !at(k).verdict && filled(k));
  // Shown their answers only when asked for: the way past a form you don't know. Check leaves them alone (the owner's
  // choice, 1 January 2027, over Check marking every empty box wrong).
  const empty = keys.filter((k) => !at(k).verdict && !filled(k));
  const markCells = (which: readonly string[]) => {
    haptic.select();
    setCells((prev) => ({ ...prev, ...Object.fromEntries(which.map((k) => [k, marked(k, at(k))])) }));
  };
  // Practice again takes Show answers' place, so a second tap meant for that one mustn't empty the table.
  const shownAt = useRef(0);
  const showAnswers = () => { shownAt.current = Date.now(); markCells(empty); };
  // Cells missed before the table was emptied again: they still come back in the mix, whatever's typed the next time.
  const missedBefore = useRef(new Set<string>());
  const notRight = () => keys.filter((k) => at(k).verdict !== 'right');
  const onward = () => { haptic.select(); onNext([...new Set([...missedBefore.current, ...notRight()])]); };
  const again = () => {
    if (Date.now() - shownAt.current < 800) return;
    haptic.select();
    for (const key of notRight()) missedBefore.current.add(key);
    setCells({});
    fields.current[keys[0]]?.focus();
  };
  return (
    <View style={{ flex: 1, paddingBottom: keyboardPadding(keyboard, insets.bottom) }}>
    <Screen
      title={title}
      largeTitle={false}
      {...sheetFooter(c, (
        <View style={{ flexDirection: 'row', gap: space.s }}>
          {checked ? <Button variant="secondary" label="Practice again" onPress={again} style={{ flex: 1 }} /> : empty.length ? <Button variant="secondary" label="Show answers" onPress={showAnswers} style={{ flex: 1 }} /> : null}
          <Button label={checked ? (last ? 'Mix them up' : isAdjectives(tense) ? 'Next adjective' : 'Next verb') : 'Check'} onPress={checked ? onward : () => markCells(toCheck)} disabled={!checked && !toCheck.length} style={{ flex: 1 }} />
        </View>
      ))}
    >
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
        <View style={{ ...readable, paddingHorizontal: space.l, paddingTop: space.s, paddingBottom: space.s, gap: space.s }}>
          {bar}
          {/* A lesson with no band and no groups to name is headed by its own title below. */}
          {band ? <FormBand band={band} /> : verb || groupTitle(language, tense, group) !== tableTitle(language, tense) ? <Text style={{ ...type.headline, color: c.text }}>{tableTitle(language, tense)}</Text> : null}
          {verb ? (
            <Form loading={loading} gap={space.s}>
              <Unread>
                <PageTitle>{verb.entry}</PageTitle>
                {verb.meaning ? <Help>{verb.meaning}</Help> : null}
                {verb.base ? <Help>{`${verb.base.name}: ${verb.base.form}`}</Help> : null}
                {verb.note ? <Help>{verb.note}</Help> : null}
              </Unread>
            </Form>
          ) : group.name ? <LessonTitle title={groupTitle(language, tense, group)} /> : null}
          {isPhrases(tense) ? <Help>Type the noun too.</Help> : null}
          {verb && group.name ? <Help>{`${group.one.charAt(0).toUpperCase()}${group.one.slice(1)}`}</Help> : null}
        </View>
        {/* Already below the header, so iOS mustn't inset it for the header again. */}
        {/* "always": a tap on empty space leaves the keyboard up. With "handled" it closed the keyboard, and then no box
            would open it again on the owner's phone (cause unknown). */}
        <SheetScroll {...scroll.scrollProps} contentInsetAdjustmentBehavior="never" keyboardShouldPersistTaps="always" gap={space.s}>
          <ColumnHeads columns={page.columns} />
          {page.rows.map((row) => {
            // A box drawn as its letters needs the row's whole width, so it goes under the row's head.
            const wide = row.cells.some(({ key }) => markOpen(at(key)));
            return (
              <View key={row.cells[0].key} style={{ flexDirection: 'row', flexWrap: wide ? 'wrap' : 'nowrap', gap: space.s }}>
                {verb ? <Text style={{ ...type.subhead, color: c.textSecondary, width: wide ? '100%' : personWidth, paddingTop: space.m }}>{row.head}</Text> : (
                  <View style={{ ...(wide ? { width: '100%' } : { flex: 1 }), paddingTop: space.s }}>
                    <Form loading={loading} gap={0}>
                      <Unread>
                        <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.headline, color: c.text }}>{row.head}</Text>
                        {row.sub ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{row.sub}</Text> : null}
                      </Unread>
                    </Form>
                  </View>
                )}
                {lead ? <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.body, color: c.text, paddingTop: space.m }}>{lead}</Text> : null}
                {row.cells.map(({ key, verb: of, label }, column) => {
                  const cell = at(key);
                  const look = cell.verdict ? toneLook(c, TONES[cell.verdict]) : { backgroundColor: c.surface, color: c.text };
                  return (
                    <View key={key} style={{ ...(markOpen(cell) ? { width: '100%' } : { flex: 1 }), gap: space.xs }}>
                      <MarkBox
                        on={markOpen(cell)}
                        text={cell.text}
                        language={language}
                        onChange={(text) => setCells((prev) => ({ ...prev, [key]: { ...prev[key], text } }))}
                        focus={() => fields.current[key]?.focus()}
                        note="Check the mark. Tap a shaded letter to change it."
                        typedNote="Check the mark"
                        onLayout={markOpen(cell) ? scroll.revealBelow : undefined}
                      >
                        <TextInput
                          ref={(field) => { fields.current[key] = field; }}
                          // Each table opens the keyboard on its first box, as the mixed questions after it do.
                          autoFocus={!loading && key === keys[0]}
                          accessibilityLabel={`${row.head}${lead ? ` ${lead}` : ''}${page.columns.length ? `, ${page.columns[column].toLowerCase()}` : ''}`}
                          value={cell.text}
                          // A checked box ignores typing but stays editable: iOS drops the keyboard when one stops being.
                          editable={!loading}
                          caretHidden={!!cell.verdict}
                          onChangeText={cell.verdict ? undefined : (text) => setCells((prev) => ({ ...prev, [key]: { ...prev[key], text } }))}
                          // After Return moves here with the keyboard already up.
                          onFocus={scroll.reveal}
                          onSubmitEditing={() => {
                            if (check(key)) return;
                            const from = keys.indexOf(key);
                            const next = [...keys.slice(from + 1), ...keys.slice(0, from)].find((k) => !at(k).verdict);
                            if (next) fields.current[next]?.focus();
                            // Return on a table already checked goes on, as the button does.
                            else if (cell.verdict) onward();
                          }}
                          keyboardLanguage={LANGUAGES[language].speech}
                          autoCapitalize="none"
                          autoCorrect={false}
                          spellCheck={false}
                          returnKeyType="next"
                          submitBehavior="submit"
                          style={{ ...type.body, ...look, minHeight: 44, paddingHorizontal: space.s, borderRadius: radius.m, ...smooth, borderWidth: 2, borderColor: cell.verdict ? 'transparent' : cell.tried ? c.warning : c.controlEdge }}
                        />
                      </MarkBox>
                      {cell.verdict && cell.verdict !== 'right' ? <Text selectable style={{ ...type.footnote, color: cell.verdict === 'wrong' ? c.danger : c.warningInk }}>{of.cells[label][0]}</Text> : null}
                      {!cell.verdict && cell.tried?.nudge === 'spelling' ? <Text style={{ ...type.footnote, color: c.warningInk }}>Check spelling</Text> : null}
                    </View>
                  );
                })}
              </View>
            );
          })}
        </SheetScroll>
      </View>
    </Screen>
    </View>
  );
}

/** Held for another try at a mark, so its box is drawn as its letters (MarkBox.tsx). */
const markOpen = (cell: Cell) => !cell.verdict && cell.tried?.nudge === 'mark';

const TONES = { right: 'good', almost: 'near', wrong: 'bad' } as const;

/** What was typed with its wrong letters crossed out, over the answer with what was missed picked out. */
function Result({ verdict, answers, typed, lang }: { verdict: Verdict; answers: readonly string[]; typed: string; lang: string }) {
  const c = usePaper();
  const comparison = compareTypedAnswer(answers, typed, lang);
  const style = { ...useComparisonStyle(comparison, 'title', lang), textAlign: 'center' as const };
  const right = verdict === 'right';
  return (
    <View accessible accessibilityLiveRegion="polite" accessibilityLabel={right ? `Right: ${typed}` : `${typed ? `Wrong. You typed ${typed}. ` : ''}Answer: ${comparison.expected.map((p) => p.text).join('')}`} style={{ alignItems: 'center', gap: space.s }}>
      {/* Nothing typed (I don't know): the panel's own label says what this is. */}
      {typed ? <Status tone={right ? 'good' : verdict === 'almost' ? 'warn' : 'bad'}>{right ? 'Right.' : verdict === 'almost' ? 'Almost' : 'Not quite'}</Status> : null}
      {right ? <Text accessibilityLanguage={lang} style={{ ...style, color: c.text }}>{typed}</Text> : (
        // What was typed steps back and the answer has a green panel of its own (the owner's choice from a mock, 1 January 2027,
        // over labels with a green answer and the answer above what was typed).
        <>
          {typed ? <Parts parts={comparison.typed} typed lang={lang} style={{ ...style, ...type.body, textAlign: 'center', color: c.textSecondary }} /> : null}
          <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: space.xs, padding: space.l, borderRadius: radius.l, ...smooth, borderWidth: 1.5, backgroundColor: c.cards?.rightFace ?? c.goodFill, borderColor: c.cards?.rightEdge ?? c.goodInk }}>
            <Text style={{ ...type.overline, color: c.goodInk }}>Answer</Text>
            <Parts parts={comparison.expected} typed={false} lang={lang} style={{ ...style, ...type.largeTitle, textAlign: 'center', color: c.text }} />
          </View>
        </>
      )}
    </View>
  );
}

/** Forms of the new group and the known ones, one at a time in no order, until each has been typed right, or, once each has been asked, until Finish anyway. */
function Mixed({ title, bar, language, tense, prompts, error, onAnswer, onFinish }: { title: string; bar: React.ReactNode; language: Language; tense: string; prompts: MixedPrompt[]; error: string | null; /** A prompt's first answer. */ onAnswer: (answer: LessonAnswer) => void; onFinish: () => void }) {
  const c = usePaper();
  // The card isn't in a ScrollView, so nothing else moves it below the header.
  const header = useHeaderInset();
  const motion = useRef<CardMotion | null>(null);
  const [queue, setQueue] = useState(prompts);
  // Counts the questions shown, a returning one again.
  const [turn, setTurn] = useState(0);
  const [text, setText] = useState('');
  const [verdict, setVerdict] = useState<Verdict>();
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (error) setSaving(false); }, [error]);
  // One answer box serves every prompt, so the keyboard stays up from one to the next; focused again if a tap had put it away.
  const input = useRef<TextInputInstance>(null);
  const askedAt = useRef(Date.now());
  useEffect(() => { input.current?.focus(); askedAt.current = Date.now(); }, [turn]);
  const retry = useSecondTry();
  // A second try keeps the keyboard: it closed on the owner's phone as the letters came up (cause unknown).
  useEffect(() => {
    if (!retry.tried) return undefined;
    const frame = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [retry.tried]);
  // The footer's box and button stay above the keyboard (as in FormsDrill).
  const insets = useSafeAreaInsets();
  const keyboard = useReservedKeyboard(verdict ? '' : String(turn), LANGUAGES[language].speech, false);
  const prompt = queue[0];
  const last = queue.length === 1 && verdict === 'right';
  const speech = LANGUAGES[language].speech;
  const lead = tableLead(language, tense);
  // The groups of a phrase's lessons are cases, so each question has a band of its own.
  const { phrase } = prompt.verb;
  const band = lessonBand(language, tense, phrase?.kase ?? '');
  // A second try with the keyboard up leaves the card short: the count and the band go, so the word stays on it.
  const short = !verdict && !!retry.tried && keyboard > 0;
  // Which ending it was instead, since telling the groups apart is what this asks.
  const mixedUp = verdict !== 'wrong' || !text.trim() ? undefined : phrase ? phraseMiss(prompt.verb, text) : groupMiss(language, prompt.verb, lineKey(tense, prompt.label), prompt.asked.answers[0], text);
  const check = (sent = text, show = false) => {
    if (verdict || !sent.trim()) return;
    const next = checkTense(sent, prompt.asked);
    if (!show && retry.hold(sent, tenseNudge(sent, prompt.asked, next, language))) return;
    // The first time round each prompt comes up once; a missed one returns after them all.
    if (turn < prompts.length) onAnswer({ prompt, ms: Date.now() - askedAt.current, ...settle(retry.tried, sent.trim(), next) });
    if (next === 'wrong') haptic.wrong(); else haptic.right();
    // Show answer marks the first answer, so the box and the result say that one.
    setText(sent);
    setVerdict(next);
  };
  const giveUp = () => {
    if (verdict) return;
    if (turn < prompts.length) onAnswer({ prompt, ms: Date.now() - askedAt.current, ...settle(retry.tried, '', 'wrong') });
    haptic.select();
    setText('');
    setVerdict('wrong');
  };
  // Once every form has been asked, the ones still coming back can be left.
  const seenAll = turn >= prompts.length || (turn === prompts.length - 1 && !!verdict);
  const finishNow = () => {
    if (saving) return;
    haptic.select();
    setSaving(true);
    onFinish();
  };
  const next = () => {
    // Return pressed twice must not finish twice.
    if (saving) return;
    haptic.select();
    if (last) { setSaving(true); onFinish(); return; }
    setQueue(afterMixed(queue, verdict === 'right'));
    setTurn(turn + 1);
    retry.clear();
    setText('');
    setVerdict(undefined);
  };
  return (
    <View style={{ flex: 1, paddingBottom: keyboardPadding(keyboard, insets.bottom) }}>
    <Screen
      title={title}
      largeTitle={false}
      footer={(
        <PickFooter
          answered={!!verdict}
          next={last ? 'Finish' : 'Next'}
          busy={saving}
          onNext={next}
          check={keyboard > 0 ? null : <FootButton label="Check" disabled={!text.trim() || text.trim() === retry.tried?.given} onPress={() => check()} />}
        >
          {/* The result shows what was typed, so the box only holds the keyboard up until Next. Not collapsable:
              React Native leaves a view that draws nothing out, so adding it as it turns clear moved the box and dropped the keyboard. */}
          {/* Out of the layout once answered, or its room leaves the result cut off above Next with the keyboard up. */}
          <View collapsable={false} pointerEvents={verdict ? 'none' : 'auto'} style={verdict ? { position: 'absolute', left: 0, right: 0, bottom: 0, opacity: 0 } : null} accessibilityElementsHidden={!!verdict}>
          <Field
            ref={input}
            label="Your answer"
            value={text}
            onChangeText={setText}
            locked={!!verdict}
            onSubmitEditing={verdict ? next : () => check()}
            keyboardLanguage={LANGUAGES[language].speech}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            returnKeyType="done"
            submitBehavior="submit"
            warn={!verdict && !!retry.tried}
            marking={!verdict && retry.tried?.nudge === 'mark'}
          />
          </View>
          {/* Under the letters, which have a note of their own, only the way out: a second line pushed the word off the card. */}
          {!verdict && retry.tried ? retry.tried.nudge === 'mark'
            ? <TextButton label="Show answer" onPress={() => check(retry.tried!.given, true)} style={{ alignSelf: 'center' }} />
            : <RetryNote tried={retry.tried} language={speech} onShow={() => check(retry.tried!.given, true)} /> : null}
          {(!verdict && !retry.tried) || (seenAll && !last) ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.m }}>
              {verdict || retry.tried ? null : <TextButton label="I don't know" onPress={giveUp} />}
              {seenAll && !last ? <TextButton label="Finish anyway" onPress={finishNow} /> : null}
            </View>
          ) : null}
        </PickFooter>
      )}
    >
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
        <PracticeCard
          questionKey={String(turn)}
          cardKey={`${turn}|${verdict ? 'answered' : 'open'}`}
          swipe={false}
          keepKeyboard={!verdict}
          motion={motion}
          onMark={() => {}}
          waiting={queue.length - 1}
          progress={bar}
          front={(
            <View style={{ width: '100%', alignItems: 'center', gap: space.s }}>
              {short ? null : <Text style={{ ...type.footnote, color: c.textSecondary }}>{turn < prompts.length ? `${turn + 1} of ${prompts.length}` : `${queue.length} left`}</Text>}
              {band && !short ? <FormBand band={band} /> : null}
              {/* A Japanese adjective's lesson covers several forms, and its name over the one asked read as the form to type. */}
              {band || formAsked(language, tense, prompt.label) ? null : <Text style={{ ...type.headline, color: c.text, textAlign: 'center' }}>{tableTitle(language, tense)}</Text>}
              <Text accessibilityRole="header" style={{ ...type.largeTitle, color: c.text, textAlign: 'center' }}>{prompt.person || prompt.verb.entry}</Text>
              {lead ? <Text accessibilityLanguage={speech} accessibilityLabel={verdict ? undefined : `${lead}, blank`} style={{ ...type.title, color: c.text, textAlign: 'center' }}>{`${lead} `}<Text style={{ color: band ? c.formInks[band.hue] : c.textTertiary, ...(verdict ? { textDecorationLine: 'underline' } : null) }}>{verdict ? prompt.asked.answers[0]?.slice(leadInAnswer(prompt.asked).length) : '______'}</Text></Text> : null}
              {prompt.person ? <Text style={{ ...type.title, color: c.text, textAlign: 'center' }}>{prompt.verb.entry}</Text> : null}
              {[prompt.verb.meaning, prompt.verb.base && `${prompt.verb.base.name}: ${prompt.verb.base.form}`, prompt.verb.note].map((line) => (
                line ? <Text key={line} style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{line}</Text> : null
              ))}
            </View>
          )}
          back={verdict ? (
            <>
              <Result verdict={verdict} answers={prompt.asked.answers} typed={text.trim()} lang={speech} />
              {mixedUp ? <Text style={{ ...type.body, color: c.text, textAlign: 'center' }}>{wholeEndings(mixedUp)}</Text> : null}
              {error ? <ErrorNote message={error} /> : null}
            </>
          ) : undefined}
        />
      </View>
    </Screen>
    </View>
  );
}
