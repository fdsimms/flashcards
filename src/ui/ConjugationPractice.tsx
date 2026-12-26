import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { keyboardPadding } from './useKeyboardInset';
import { useReservedKeyboard } from './useReservedKeyboard';
import { cleanAnswer, type Verdict } from '../core/forms';
import { studyDayKey } from '../core/day';
import type { Tried } from '../core/secondTry';
import { RetryNote, useSecondTry } from './useSecondTry';
import { failureText } from '../core/failure';
import { ghostWords, nothing } from '../core/ghost';
import { compareTypedAnswer } from '../core/typedCompare';
import type { Repo } from '../db/repo';
import { LANGUAGES } from '../reader/languages';
import { formBase, helperNote } from '../tools/formAsk';
import { checkTense, tenseNudge } from '../tools/tenseCards';
import { formBand } from '../tools/formBand';
import { FormBand } from './FormBand';
import type { Language } from '../reader/api';
import { afterMixed, cellAsk, cellKey, conjugationTable, FILL_VERBS, mixedPrompts, tableKey, tableLead, tableShape, tableTitle, type MixedPrompt, type Table, type TableVerb } from '../tools/conjugationTables';
import { ColumnHeads, PERSON_WIDTH } from './ConjugationTable';
import { Form, Unread } from './Ghost';
import { haptic } from './haptics';
import { Button, EmptyState, ErrorNote, Field, Help, Loading, PageTitle, ProgressBar, Screen, Text, TextInput, toneLook } from './kit';
import { MarkTiles } from './MarkTiles';
import { SheetScroll, sheetFooter } from './SheetScroll';
import type { CardMotion } from './SwipeCard';
import { radius, readable, smooth, space, type, usePaper } from './theme';
import { FootButton, PickFooter, PracticeCard } from './tools/PracticeCard';
import { Parts, useComparisonStyle } from './TypedDiff';
import { useHeaderInset } from './useHeaderInset';
import { useRevealOverKeyboard } from './useRevealOverKeyboard';

/**
 * A tense's conjugation practice (conjugationTables.ts): a verb's table filled in, then its forms in mixed order.
 * Finishing lets the cards that ask the tense go on, and takes every mixed form typed right: one missed comes back, and
 * a cell missed in the table is among them.
 */
export function ConjugationPractice({ repo, language, tense, deck, onDone }: { repo: Repo; language: Language; tense: string; deck: string; onDone: () => void }) {
  const [table, setTable] = useState<Table | null>();
  const [prompts, setPrompts] = useState<MixedPrompt[]>([]);
  // The verbs' tables come first, then `prompts`, then the end.
  const [step, setStep] = useState(0);
  const missed = useRef(new Set<string>());
  const [error, setError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  useEffect(() => {
    let live = true;
    setError(null);
    Promise.all([repo.listNotes(), repo.listCards(deck)])
      .then(([notes, cards]) => {
        if (!live) return;
        const found = conjugationTable(notes, cards, deck, language, tense) ?? null;
        setTable(found);
        missed.current = new Set();
      })
      .catch((e) => { if (live) setError(failureText(e, { what: "Couldn't load this deck's verbs.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, deck, language, tense, loads]);

  // A table practiced for the first time is today's one new table (tableHolds.ts); practicing one again isn't.
  const save = async () => {
    const key = tableKey(language, tense);
    const [done, collection] = await Promise.all([repo.formTablesDone(), repo.collectionSettings()]);
    if (!done.includes(key)) await repo.saveFormTableDay(studyDayKey(new Date(), collection.dayStartsAtHour));
    await repo.saveFormTableDone(key);
  };
  const finish = () => {
    save()
      .then(() => { setStep((n) => n + 1); })
      .catch((e) => setError(failureText(e, { what: "Couldn't save that you practiced this.", next: 'Try again.' })));
  };

  const title = 'Practice the forms';
  // Kept here rather than in a table, so the next verb's table isn't held back a frame while it's measured again.
  const header = useHeaderInset();
  // The tense says which people the table has rows for, so only the verb is still missing.
  const shape = tableShape(language, tense);
  if (table === undefined && shape && !error) {
    const base = formBase(language, tense);
    const note = helperNote(language, tense);
    const verb: TableVerb = { noteId: '', entry: ghostWords(7, language), meaning: ghostWords(12), cells: {}, ...(base ? { base: { name: base.name, form: ghostWords(8, language) } } : {}), ...(note ? { note } : {}) };
    return <FillTable key="loading" loading header={header} title={title} bar={<ProgressBar value={1 / (FILL_VERBS * 3)} />} language={language} tense={tense} table={{ shape, example: verb, fill: [verb] }} verb={verb} last={false} onNext={nothing} />;
  }
  if (!table) {
    return (
      <Screen title={title} largeTitle={false}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>
          {table === null
            ? <EmptyState icon="textformat" title="Not enough verbs" body="Practice needs two regular verbs you've studied in this deck, with their forms filled in." />
            : <Loading error={error} onRetry={() => setLoads((n) => n + 1)} />}
        </ScrollView>
      </Screen>
    );
  }
  const verbs = table.fill.length;
  // The bar's three parts: the tables, the mixed forms, the end.
  const progress = step < verbs ? (step + 1) / (verbs * 3) : step === verbs ? 2 / 3 : 1;
  const bar = <ProgressBar value={progress} />;
  if (step < verbs) {
    return <FillTable key={step} header={header} title={title} bar={bar} language={language} tense={tense} table={table} verb={table.fill[step]} last={step === verbs - 1} onNext={(labels) => {
      for (const label of labels) missed.current.add(cellKey(table.fill[step], label));
      if (step === verbs - 1) setPrompts(mixedPrompts(language, tense, table, missed.current));
      setStep(step + 1);
    }} />;
  }
  if (step === verbs) return <Mixed title={title} bar={bar} language={language} tense={tense} prompts={prompts} error={error} onFinish={finish} />;
  return (
    <Screen title={title} largeTitle={false} footer={(
      <View style={{ gap: space.m }}>
        <FootButton label="Done" onPress={onDone} />
        <FootButton variant="secondary" label="Practice again" onPress={() => { missed.current = new Set(); setStep(0); }} />
      </View>
    )}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, paddingTop: space.s, gap: space.l }}>
        {bar}
        <EmptyState icon="checkmark.circle" title="Practiced" />
      </ScrollView>
    </Screen>
  );
}

interface Cell { text: string; verdict?: Verdict; tried?: Tried }

/**
 * One verb's table, filled in in any order. Return checks a field and goes to the next unchecked one; leaving a field
 * any other way checks nothing, since a stray tap marked a half-typed form wrong. The verb stays put above the table,
 * which scrolls under it: the keyboard scrolls a lower field into view, and took the verb with it.
 */
function FillTable({ loading = false, header, title, bar, language, tense, table, verb, last, onNext }: { /** `verb` is only a sample. */ loading?: boolean; header: ReturnType<typeof useHeaderInset>; title: string; bar: React.ReactNode; language: Language; tense: string; table: Table; verb: TableVerb; last: boolean; /** The cells not typed right. */ onNext: (missed: string[]) => void }) {
  const c = usePaper();
  const labels = table.shape.rows.flatMap((r) => r.labels);
  const lead = tableLead(language, tense);
  const [cells, setCells] = useState<Record<string, Cell>>({});
  const fields = useRef<Record<string, TextInputInstance | null>>({});
  const tiles = useRevealOverKeyboard();
  const at = (label: string): Cell => cells[label] ?? { text: '' };
  // A near miss is held for a second try the first time; after that the field is marked as it stands.
  const marked = (label: string, cell: Cell): Cell => {
    const asked = cellAsk(language, tense, verb, label);
    const verdict = checkTense(cell.text, asked);
    const nudge = cell.tried ? undefined : tenseNudge(cell.text, asked, verdict, language);
    return nudge ? { ...cell, tried: { given: cell.text, nudge } } : { ...cell, verdict };
  };
  /** True when the field stays open for another try. */
  const check = (label: string): boolean => {
    const cell = at(label);
    if (cell.verdict || !cell.text.trim()) return false;
    // Leaving a held field as it was isn't the second try.
    if (cell.tried && cleanAnswer(cell.text) === cleanAnswer(cell.tried.given)) return false;
    const next = marked(label, cell);
    if (next.verdict && next.verdict !== 'wrong') haptic.right(); else haptic.wrong();
    setCells((all) => ({ ...all, [label]: next }));
    return !next.verdict;
  };
  const checked = labels.every((l) => at(l).verdict);
  // An empty field checked from the button is shown its answer: the way past a form you don't know.
  const band = formBand(language, tense);
  const checkAll = () => { haptic.select(); setCells(Object.fromEntries(labels.map((l) => [l, marked(l, at(l))]))); };
  return (
    <Screen
      title={title}
      largeTitle={false}
      {...sheetFooter(c, <Button label={checked ? (last ? 'Mix them up' : 'Next verb') : 'Check'} onPress={checked ? () => { haptic.select(); onNext(labels.filter((l) => at(l).verdict !== 'right')); } : checkAll} disabled={!checked && !labels.some((l) => at(l).text.trim())} />)}
    >
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
        <View style={{ ...readable, paddingHorizontal: space.l, paddingTop: space.s, paddingBottom: space.s, gap: space.s }}>
          {bar}
          {band ? <FormBand band={band} boxed /> : <Text style={{ ...type.headline, color: c.text }}>{tableTitle(language, tense)}</Text>}
          <Form loading={loading} gap={space.s}>
            <Unread>
              <PageTitle>{verb.entry}</PageTitle>
              {verb.meaning ? <Help>{verb.meaning}</Help> : null}
              {verb.base ? <Help>{`${verb.base.name}: ${verb.base.form}`}</Help> : null}
              {verb.note ? <Help>{verb.note}</Help> : null}
            </Unread>
          </Form>
        </View>
        {/* Already below the header, so iOS mustn't inset it for the header again. */}
        <SheetScroll {...tiles.scrollProps} contentInsetAdjustmentBehavior="never" automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" gap={space.s}>
          <ColumnHeads columns={table.shape.columns} />
          {table.shape.rows.map((row) => (
            <View key={row.person} style={{ flexDirection: 'row', gap: space.s }}>
              <Text style={{ ...type.subhead, color: c.textSecondary, width: PERSON_WIDTH, paddingTop: space.m }}>{row.person}</Text>
              {lead ? <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.body, color: c.text, paddingTop: space.m }}>{lead}</Text> : null}
              {row.labels.map((label, column) => {
                const cell = at(label);
                const look = cell.verdict ? toneLook(c, TONES[cell.verdict]) : { backgroundColor: c.surface, color: c.text };
                return (
                  <View key={label} style={{ flex: 1, gap: space.xs }}>
                    <TextInput
                      ref={(field) => { fields.current[label] = field; }}
                      accessibilityLabel={`${row.person}${lead ? ` ${lead}` : ''}${table.shape.columns.length ? `, ${table.shape.columns[column].toLowerCase()}` : ''}`}
                      value={cell.text}
                      editable={!cell.verdict && !loading}
                      onChangeText={(text) => setCells((all) => ({ ...all, [label]: { ...all[label], text } }))}
                      onSubmitEditing={() => {
                        if (check(label)) return;
                        const from = labels.indexOf(label);
                        const next = [...labels.slice(from + 1), ...labels.slice(0, from)].find((l) => !at(l).verdict);
                        if (next) fields.current[next]?.focus();
                        else fields.current[label]?.blur();
                      }}
                      keyboardLanguage={LANGUAGES[language].speech}
                      autoCapitalize="none"
                      autoCorrect={false}
                      spellCheck={false}
                      returnKeyType="next"
                      submitBehavior="submit"
                      style={{ ...type.body, ...look, minHeight: 44, paddingHorizontal: space.s, borderRadius: radius.m, ...smooth, borderWidth: 2, borderColor: cell.verdict ? 'transparent' : cell.tried ? c.warning : c.controlEdge }}
                    />
                    {cell.verdict && cell.verdict !== 'right' ? <Text selectable style={{ ...type.footnote, color: cell.verdict === 'wrong' ? c.danger : c.warningInk }}>{verb.cells[label][0]}</Text> : null}
                    {!cell.verdict && cell.tried ? <Text style={{ ...type.footnote, color: c.warningInk }}>{cell.tried.nudge === 'mark' ? 'Check the mark' : 'Check spelling'}</Text> : null}
                    {!cell.verdict && cell.tried?.nudge === 'mark' ? (
                      <View onLayout={tiles.reveal}>
                        <MarkTiles
                          text={cell.text}
                          language={language}
                          // Its field takes the focus, so return checks it.
                          onChange={(text) => { setCells((all) => ({ ...all, [label]: { ...all[label], text } })); fields.current[label]?.focus(); }}
                        />
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}
        </SheetScroll>
      </View>
    </Screen>
  );
}

const TONES = { right: 'good', almost: 'near', wrong: 'bad' } as const;

/** What was typed with its wrong letters crossed out, over the answer with what was missed picked out. */
function Result({ verdict, answers, typed, lang }: { verdict: Verdict; answers: readonly string[]; typed: string; lang: string }) {
  const c = usePaper();
  const comparison = compareTypedAnswer(answers, typed, lang);
  const style = { ...useComparisonStyle(comparison, 'title', lang), textAlign: 'center' as const };
  const right = verdict === 'right';
  return (
    <View accessible accessibilityLiveRegion="polite" accessibilityLabel={right ? `Right: ${typed}` : `Wrong. You typed ${typed}. Answer: ${comparison.expected.map((p) => p.text).join('')}`} style={{ alignItems: 'center', gap: space.s }}>
      {right ? null : <Parts parts={comparison.typed} typed lang={lang} style={{ ...style, color: c.text }} />}
      {right
        ? <Text accessibilityLanguage={lang} style={{ ...style, color: c.goodInk }}>{typed}</Text>
        : <Parts parts={comparison.expected} typed={false} lang={lang} style={{ ...style, color: c.text }} />}
    </View>
  );
}

/** The filled verbs' forms, one at a time in no order, until each has been typed right. */
function Mixed({ title, bar, language, tense, prompts, error, onFinish }: { title: string; bar: React.ReactNode; language: Language; tense: string; prompts: MixedPrompt[]; error: string | null; onFinish: () => void }) {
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
  useEffect(() => { input.current?.focus(); }, [turn]);
  // The footer's box and button stay above the keyboard (as in FormsDrill).
  const insets = useSafeAreaInsets();
  const keyboard = useReservedKeyboard(verdict ? '' : String(turn), LANGUAGES[language].speech, false);
  const prompt = queue[0];
  const last = queue.length === 1 && verdict === 'right';
  const retry = useSecondTry();
  const speech = LANGUAGES[language].speech;
  const lead = tableLead(language, tense);
  const band = formBand(language, tense);
  const check = (sent = text, show = false) => {
    if (verdict || !sent.trim()) return;
    const next = checkTense(sent, prompt.asked);
    if (!show && retry.hold(sent, tenseNudge(sent, prompt.asked, next, language))) return;
    if (next === 'wrong') haptic.wrong(); else haptic.right();
    // Show answer marks the first answer, so the box and the result say that one.
    setText(sent);
    setVerdict(next);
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
          check={<FootButton label="Check" disabled={!text.trim() || text.trim() === retry.tried?.given} onPress={() => check()} />}
        >
          {/* The result shows what was typed, so the box only holds the keyboard up until Next. */}
          <View style={{ opacity: verdict ? 0 : 1 }} accessibilityElementsHidden={!!verdict}>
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
          />
          </View>
          {!verdict && retry.tried ? <RetryNote tried={retry.tried} text={text} onChangeText={setText} language={speech} onShow={() => check(retry.tried!.given, true)} /> : null}
        </PickFooter>
      )}
    >
      <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
        <PracticeCard
          questionKey={String(turn)}
          cardKey={`${turn}|${verdict ? 'answered' : 'open'}`}
          swipe={false}
          motion={motion}
          onMark={() => {}}
          waiting={queue.length - 1}
          progress={bar}
          band={band ? <FormBand band={band} /> : undefined}
          front={(
            <View style={{ width: '100%', alignItems: 'center', gap: space.s }}>
              <Text style={{ ...type.footnote, color: c.textSecondary }}>{turn < prompts.length ? `${turn + 1} of ${prompts.length}` : `${queue.length} left`}</Text>
              {band ? null : <Text style={{ ...type.headline, color: c.text, textAlign: 'center' }}>{tableTitle(language, tense)}</Text>}
              <Text accessibilityRole="header" style={{ ...type.largeTitle, color: c.text, textAlign: 'center' }}>{prompt.person}</Text>
              {lead ? <Text accessibilityLanguage={speech} accessibilityLabel={`${lead}, blank`} style={{ ...type.title, color: c.text, textAlign: 'center' }}>{`${lead} `}<Text style={{ color: band ? c.formInks[band.hue] : c.textTertiary }}>______</Text></Text> : null}
              <Text style={{ ...type.title, color: c.text, textAlign: 'center' }}>{prompt.verb.entry}</Text>
              {[prompt.verb.meaning, prompt.verb.base && `${prompt.verb.base.name}: ${prompt.verb.base.form}`, prompt.verb.note].map((line) => (
                line ? <Text key={line} style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{line}</Text> : null
              ))}
            </View>
          )}
          back={verdict ? (
            <>
              <Result verdict={verdict} answers={prompt.asked.answers} typed={text.trim()} lang={speech} />
              {error ? <ErrorNote message={error} /> : null}
            </>
          ) : undefined}
        />
      </View>
    </Screen>
    </View>
  );
}
