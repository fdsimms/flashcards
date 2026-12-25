import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { CASE_LANGUAGES, caseName, governorId, type GovernedCase } from '../../tools/cases';
import { pageRoute } from '../../tools/grammarBook/book';
import type { CaseGuide, CaseName } from '../../tools/grammarBook/types';
import { ADJECTIVE_HEAD, adjectiveTable, casePool, caseTable, ENDING_ROWS, endingRows, type BookWord, type Count } from '../../tools/grammarBook/yourWords';
import { shownStress } from '../../tools/russian/stress';
import { ExplanationTable } from '../ExplanationTable';
import { Chip, Group, Help, InLine, Section, Segments, Text, TextButton } from '../kit';
import { PlayPill } from '../PlayButton';
import { radius, smooth, space, type, useTheme } from '../theme';
import { BookRow, Form, MarkedText } from './BookRow';
import { BookSentence } from './BookSentence';

/** Plays a word or a line (`useGrammarGlossing`): its recording where the deck has one, else the phone's voice. */
export type OnPlay = (text: string, language: Language) => void;

const COUNTS: { value: Count; label: string }[] = [{ value: 'singular', label: 'One' }, { value: 'plural', label: 'More than one' }];
/** How many words a table is offered on at once, as chips. */
const WORD_CHIPS = 6;

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The ways a case is used, each with a line to hear. */
export function CaseUses({ language, guide, onPlay }: { language: Language; guide: CaseGuide; onPlay: OnPlay }) {
  const c = useTheme();
  if (!guide.uses?.length) return null;
  return (
    <Section title="When to use it">
      <Group>
        {guide.uses.map((u, i) => (
          <BookRow key={u.what} first={i === 0} right={<PlayPill label={`Play "${u.text}"`} onPlay={() => onPlay(u.text, language)} />}>
            <Text style={{ ...type.subhead, color: c.textSecondary }}>{u.what}</Text>
            <BookSentence language={language} marked={u.text} english={u.english} />
          </BookRow>
        ))}
      </Group>
    </Section>
  );
}

/** A case's endings on the learner's own nouns, and how they go. `plural`: the page is about more than one, so there's no choice of count. */
export function Endings({ language, guide, plural, words, loaded }: { language: Language; guide: CaseGuide; plural: boolean; words: readonly BookWord[]; loaded: boolean }) {
  const c = useTheme();
  const [chosen, setCount] = useState<Count>('singular');
  const [turn, setTurn] = useState(0);
  const count = plural ? 'plural' : chosen;
  const { rows, more } = endingRows(words, guide.case, count, turn);
  return (
    <Section title={rows.length ? 'The endings, on your words' : 'The endings'}>
      {plural ? null : <Segments options={COUNTS} value={chosen} onChange={(next) => { setCount(next); setTurn(0); }} />}
      {rows.length ? (
        <View style={{ borderRadius: radius.m, ...smooth, overflow: 'hidden' }}>
          {rows.map((r, i) => (
            <View key={r.noteId} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, paddingHorizontal: space.m, backgroundColor: i % 2 ? undefined : c.fill }}>
              <View style={{ flex: 1 }}>
                <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.body, color: c.text }}>{r.stressed ?? r.word}</Text>
                <Text style={{ ...type.footnote, color: c.textSecondary }}>{r.meaning}</Text>
              </View>
              <Form language={language} stem={r.stem} ending={r.ending} style={{ flex: 1 }} />
            </View>
          ))}
        </View>
      ) : loaded ? <Help>None of your words has this form yet.</Help> : null}
      <MarkedText language={language} text={count === 'plural' ? guide.many : guide.one} />
      {more ? <TextButton label="Show other words" icon="arrow.triangle.2.circlepath" onPress={() => setTurn((t) => t + 1)} style={{ alignSelf: 'flex-start' }} /> : null}
    </Section>
  );
}

/** The words a case comes after, as chips, and what the one picked means, in a line. Nothing for a case no word here takes. */
export function Governors({ language, of, title, onPlay }: { language: Language; of: CaseName | GovernedCase; title: string; onPlay: OnPlay }) {
  const c = useTheme();
  const [picked, setPicked] = useState(0);
  const list = CASE_LANGUAGES[language]?.governors.filter((g) => g.case === of) ?? [];
  const shown = list[picked] ?? list[0];
  if (!shown) return null;
  return (
    <Section title={title}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {list.map((g, i) => <Chip key={governorId(g)} tight label={governorId(g)} selected={g === shown} accessibilityLanguage={LANGUAGES[language].speech} onPress={() => setPicked(i)} />)}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, backgroundColor: c.fill, borderRadius: radius.l, ...smooth, padding: space.l }}>
        <View style={{ flex: 1, gap: space.xs }}>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>{`${shownStress(language, shown.word)}: ${shown.meaning}`}</Text>
          {/* Keyed on the word: a sentence keeps its popup and its words' meanings, which belong to the one before. */}
          <BookSentence key={governorId(shown)} language={language} marked={shown.example.text} english={shown.example.translation} />
        </View>
        <PlayPill raised label="Play the example" onPlay={() => onPlay(shown.example.text, language)} />
      </View>
    </Section>
  );
}

/** Every case with the words that take it, for the page of them all. */
export function AllGovernors({ language, onPlay }: { language: Language; onPlay: OnPlay }) {
  const cases: readonly GovernedCase[] = CASE_LANGUAGES[language]?.cases ?? [];
  return <>{cases.map((name) => <Governors key={name} language={language} of={name} title={caseName(name)} onPlay={onPlay} />)}</>;
}

/** The words something can be shown on, a few at a time: the one shown is chosen, and Show other words brings the next few. */
export function useWordChoice<T extends { noteId: string; word: string }>(pool: readonly T[], language: Language): { word?: T; chips: React.ReactNode } {
  const [turn, setTurn] = useState(0);
  const [picked, setPicked] = useState<string>();
  const turns = Math.ceil(pool.length / WORD_CHIPS);
  const start = (turns ? turn % turns : 0) * WORD_CHIPS;
  const offered = pool.slice(start, start + WORD_CHIPS);
  const word = offered.find((w) => w.noteId === picked) ?? offered[0];
  const chips = (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {offered.map((w) => <Chip key={w.noteId} tight label={w.word} selected={w === word} accessibilityLanguage={LANGUAGES[language].speech} onPress={() => setPicked(w.noteId)} />)}
      </View>
      {turns > 1 ? <TextButton label="Show other words" icon="arrow.triangle.2.circlepath" onPress={() => { setTurn((t) => t + 1); setPicked(undefined); }} style={{ alignSelf: 'flex-start' }} /> : null}
    </>
  );
  return { word, chips };
}

/** One of the learner's nouns in every case, each row opening its case's page. */
export function AllCases({ language, cases, words, loaded }: { language: Language; cases: readonly CaseGuide[]; words: readonly BookWord[]; loaded: boolean }) {
  const c = useTheme();
  const router = useRouter();
  const [chosen, setCount] = useState<Count>('singular');
  const { word, chips } = useWordChoice(useMemo(() => casePool(words), [words]), language);
  const singular = word ? caseTable(word, cases, 'singular') : [];
  const plural = word ? caseTable(word, cases, 'plural') : [];
  // A word with only one of them (buty, mleko) is shown in the one it has.
  const count: Count = chosen === 'plural' ? (plural.length ? 'plural' : 'singular') : singular.length ? 'singular' : 'plural';
  const rows = count === 'plural' ? plural : singular;
  const forms = new Map(rows.map((r) => [r.guide.case, r]));
  return (
    <Section title={word ? 'On your words' : 'The cases'}>
      {word ? (
        <>
          <InLine><Help>Pick one of your words to see it in each.</Help></InLine>
          {chips}
          {singular.length && plural.length ? <Segments options={COUNTS} value={count} onChange={setCount} /> : null}
        </>
      ) : loaded ? <Help>None of your words has its cases yet.</Help> : null}
      <Group>
        {cases.map((guide, i) => {
          const form = forms.get(guide.case);
          const page = (count === 'plural' && guide.pluralPage) || guide.page || guide.pluralPage;
          const name = capital(guide.case);
          return (
            <BookRow
              key={guide.case}
              first={i === 0}
              onPress={page ? () => router.push(pageRoute(page)) : undefined}
              accessibilityLabel={[name, guide.use, guide.after, form ? form.stem + form.ending : ''].filter(Boolean).join('. ')}
              right={form ? <Form language={language} stem={form.stem} ending={form.ending} style={{ flexShrink: 1, textAlign: 'right' }} /> : null}
            >
              <Text style={{ ...type.body, fontWeight: '600', color: c.text }}>{name}</Text>
              <Text style={{ ...type.subhead, color: c.textSecondary }}>{guide.use}</Text>
              {guide.after ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{guide.after}</Text> : null}
            </BookRow>
          );
        })}
      </Group>
    </Section>
  );
}

/** One of the learner's adjectives in every case. Nothing with none whose every form is known: the page's text has a table of its own. */
export function AdjectiveOnYours({ language, cases, words }: { language: Language; cases: readonly CaseGuide[]; words: readonly BookWord[] }) {
  const pool = useMemo(() => {
    const having = words.filter((w) => adjectiveTable(w, cases));
    const studied = having.filter((w) => w.studied);
    return studied.length >= ENDING_ROWS ? studied : having;
  }, [words, cases]);
  const { word, chips } = useWordChoice(pool, language);
  const rows = word ? adjectiveTable(word, cases) : undefined;
  if (!rows) return null;
  const plain = (text: string) => [{ text, language: false }];
  return (
    <Section title="On your words">
      {chips}
      <ExplanationTable
        speech={LANGUAGES[language].speech}
        table={{
          head: [plain(''), ...ADJECTIVE_HEAD.map(plain)],
          rows: rows.map((r) => [plain(capital(r.case)), ...r.cells.map(({ stem, ending }) => [{ text: stem, language: false }, ...(ending ? [{ text: ending, language: true }] : [])])]),
        }}
      />
    </Section>
  );
}
