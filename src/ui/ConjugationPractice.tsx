import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { keyboardPadding } from './useKeyboardInset';
import { useReservedKeyboard } from './useReservedKeyboard';
import type { Verdict } from '../core/forms';
import { failureText } from '../core/failure';
import type { Repo } from '../db/repo';
import { LANGUAGES } from '../reader/languages';
import type { Language } from '../reader/api';
import { checkCell, conjugationTable, mixedPrompts, tableKey, type MixedPrompt, type Table, type TableVerb } from '../tools/conjugationTables';
import { ColumnHeads, PERSON_WIDTH } from './ConjugationTable';
import { haptic } from './haptics';
import { Button, EmptyState, ErrorNote, Field, Loading, ProgressBar, Screen, Text, TextInput } from './kit';
import { radius, readable, smooth, space, type, useTheme } from './theme';

/**
 * A tense's conjugation practice (conjugationTables.ts): two verbs' tables filled in, then their forms in mixed order.
 * Finishing lets the cards that ask the tense go on. Wrong answers are shown and don't hold anything up.
 */
export function ConjugationPractice({ repo, language, tense, deck, onDone }: { repo: Repo; language: Language; tense: string; deck: string; onDone: () => void }) {
  const [table, setTable] = useState<Table | null>();
  const [prompts, setPrompts] = useState<MixedPrompt[]>([]);
  // The verbs' tables come first, then `prompts`, then the end.
  const [step, setStep] = useState(0);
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
        setPrompts(found ? mixedPrompts(found) : []);
      })
      .catch((e) => { if (live) setError(failureText(e, { what: "Couldn't load this deck's verbs.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, deck, language, tense, loads]);

  const finish = () => {
    repo.saveFormTableDone(tableKey(language, tense))
      .then(() => { setStep((n) => n + 1); })
      .catch((e) => setError(failureText(e, { what: "Couldn't save that you practiced this.", next: 'Try again.' })));
  };

  const title = 'Practice the forms';
  if (!table) {
    return (
      <Screen title={title} largeTitle={false}>
        {table === null
          ? <EmptyState icon="textformat" title="Not enough verbs" body="Practice needs two regular verbs in this deck with their forms filled in." />
          : <Loading error={error} onRetry={() => setLoads((n) => n + 1)} />}
      </Screen>
    );
  }
  const verbs = table.fill.length;
  // The bar's three parts: the tables, the mixed forms, the end.
  const progress = step < verbs ? (step + 1) / (verbs * 3) : step === verbs ? 2 / 3 : 1;
  const bar = <ProgressBar value={progress} style={{ marginHorizontal: space.l, marginTop: space.s }} />;
  if (step < verbs) {
    return <FillTable key={step} title={title} bar={bar} language={language} table={table} verb={table.fill[step]} last={step === verbs - 1} onNext={() => setStep(step + 1)} />;
  }
  if (step === verbs) return <Mixed title={title} bar={bar} language={language} prompts={prompts} error={error} onFinish={finish} />;
  return (
    <Screen title={title} largeTitle={false} footer={(
      <View style={{ gap: space.s }}>
        <Button label="Done" onPress={onDone} />
        <Button variant="tinted" label="Practice again" onPress={() => { setPrompts(mixedPrompts(table)); setStep(0); }} />
      </View>
    )}>
      {bar}
      <EmptyState icon="checkmark.circle" title="Forms practiced" body="Cards that ask for these forms can now ask you their questions." />
    </Screen>
  );
}

interface Cell { text: string; verdict?: Verdict }

/** One verb's table, filled in in any order. Return checks a field and goes to the next empty one. */
function FillTable({ title, bar, language, table, verb, last, onNext }: { title: string; bar: React.ReactNode; language: Language; table: Table; verb: TableVerb; last: boolean; onNext: () => void }) {
  const c = useTheme();
  const labels = table.shape.rows.flatMap((r) => r.labels);
  const [cells, setCells] = useState<Record<string, Cell>>({});
  const fields = useRef<Record<string, TextInputInstance | null>>({});
  const at = (label: string): Cell => cells[label] ?? { text: '' };
  const marked = (label: string, cell: Cell): Cell => ({ ...cell, verdict: checkCell(cell.text, verb.cells[label], Object.values(verb.cells).flatMap((a) => (a[0] === verb.cells[label][0] ? [] : [...a]))) });
  const check = (label: string) => {
    const cell = at(label);
    if (cell.verdict || !cell.text.trim()) return;
    const next = marked(label, cell);
    if (next.verdict === 'wrong') haptic.wrong(); else haptic.right();
    setCells((all) => ({ ...all, [label]: next }));
  };
  const checked = labels.every((l) => at(l).verdict);
  // An empty field checked from the button is shown its answer: the way past a form you don't know.
  const checkAll = () => { haptic.select(); setCells(Object.fromEntries(labels.map((l) => [l, marked(l, at(l))]))); };
  return (
    <Screen
      title={title}
      largeTitle={false}
      footer={<Button label={checked ? (last ? 'Mix them up' : 'Next verb') : 'Check'} onPress={checked ? () => { haptic.select(); onNext(); } : checkAll} disabled={!checked && !labels.some((l) => at(l).text.trim())} />}
    >
      {bar}
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...readable, padding: space.l, gap: space.s }}>
        <Text accessibilityRole="header" style={{ ...type.title, color: c.text }}>{verb.entry}</Text>
        {verb.meaning ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{verb.meaning}</Text> : null}
        <ColumnHeads columns={table.shape.columns} />
        {table.shape.rows.map((row) => (
          <View key={row.person} style={{ flexDirection: 'row', gap: space.s }}>
            <Text style={{ ...type.subhead, color: c.textSecondary, width: PERSON_WIDTH, paddingTop: space.m }}>{row.person}</Text>
            {row.labels.map((label, column) => {
              const cell = at(label);
              const wrong = cell.verdict === 'wrong';
              const color = !cell.verdict ? c.border : wrong ? c.danger : cell.verdict === 'almost' ? c.warning : c.goodInk;
              return (
                <View key={label} style={{ flex: 1, gap: space.xs }}>
                  <TextInput
                    ref={(field) => { fields.current[label] = field; }}
                    accessibilityLabel={`${row.person}${table.shape.columns.length ? `, ${table.shape.columns[column].toLowerCase()}` : ''}`}
                    value={cell.text}
                    editable={!cell.verdict}
                    onChangeText={(text) => setCells((all) => ({ ...all, [label]: { text } }))}
                    onBlur={() => check(label)}
                    onSubmitEditing={() => {
                      check(label);
                      const from = labels.indexOf(label);
                      const next = [...labels.slice(from + 1), ...labels.slice(0, from)].find((l) => !at(l).verdict && !at(l).text.trim());
                      if (next) fields.current[next]?.focus();
                      else fields.current[label]?.blur();
                    }}
                    keyboardLanguage={LANGUAGES[language].speech}
                    autoCapitalize="none"
                    autoCorrect={false}
                    spellCheck={false}
                    returnKeyType="next"
                    submitBehavior="submit"
                    style={{ ...type.body, color: c.text, minHeight: 44, paddingHorizontal: space.s, borderRadius: radius.m, ...smooth, borderWidth: 2, borderColor: color, backgroundColor: c.surface }}
                  />
                  {cell.verdict && cell.verdict !== 'right' ? <Text selectable style={{ ...type.footnote, color }}>{verb.cells[label][0]}</Text> : null}
                </View>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

/** The forms of both verbs, one at a time in no order. */
function Mixed({ title, bar, language, prompts, error, onFinish }: { title: string; bar: React.ReactNode; language: Language; prompts: MixedPrompt[]; error: string | null; onFinish: () => void }) {
  const c = useTheme();
  const [index, setIndex] = useState(0);
  const [text, setText] = useState('');
  const [verdict, setVerdict] = useState<Verdict>();
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (error) setSaving(false); }, [error]);
  // One answer box serves every prompt, so the keyboard stays up from one to the next; focused again if a tap had put it away.
  const input = useRef<TextInputInstance>(null);
  useEffect(() => { input.current?.focus(); }, [index]);
  // The footer's box and button stay above the keyboard (as in FormsDrill).
  const insets = useSafeAreaInsets();
  const keyboard = useReservedKeyboard(verdict ? '' : String(index), LANGUAGES[language].speech, false);
  const prompt = prompts[index];
  const last = index === prompts.length - 1;
  const check = () => {
    if (verdict || !text.trim()) return;
    const next = checkCell(text, prompt.answers, prompt.others);
    if (next === 'wrong') haptic.wrong(); else haptic.right();
    setVerdict(next);
  };
  const next = () => {
    // Return pressed twice must not finish twice.
    if (saving) return;
    haptic.select();
    if (last) { setSaving(true); onFinish(); return; }
    setIndex(index + 1);
    setText('');
    setVerdict(undefined);
  };
  const color = verdict === 'wrong' ? c.danger : verdict === 'almost' ? c.warning : c.goodInk;
  return (
    <View style={{ flex: 1, paddingBottom: keyboardPadding(keyboard, insets.bottom) }}>
    <Screen
      title={title}
      largeTitle={false}
      footer={(
        <View style={{ gap: space.s }}>
          <Field
            ref={input}
            label="Your answer"
            value={text}
            onChangeText={setText}
            locked={!!verdict}
            onSubmitEditing={verdict ? next : check}
            keyboardLanguage={LANGUAGES[language].speech}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            returnKeyType="done"
            submitBehavior="submit"
            error={verdict === 'wrong'}
          />
          {verdict
            ? <Button label={last ? 'Finish' : 'Next'} busy={saving} onPress={next} />
            : <Button label="Check" disabled={!text.trim()} onPress={check} />}
        </View>
      )}
    >
      {bar}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...readable, padding: space.l, gap: space.m, alignItems: 'center' }}>
        <Text accessibilityRole="header" style={{ ...type.largeTitle, color: c.text, textAlign: 'center' }}>{prompt.person}</Text>
        <Text style={{ ...type.title, color: c.text, textAlign: 'center' }}>{prompt.entry}</Text>
        {prompt.meaning ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{prompt.meaning}</Text> : null}
        {verdict ? <Text selectable accessibilityLiveRegion="polite" style={{ ...type.cardBack, color, textAlign: 'center' }}>{prompt.answers[0]}</Text> : null}
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${index + 1} of ${prompts.length}`}</Text>
        {error ? <ErrorNote message={error} /> : null}
      </ScrollView>
    </Screen>
    </View>
  );
}
