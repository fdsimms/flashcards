import type { Language } from '../reader/api';
import { besidePart, changedFrom, NOTHING, shownPart, type GroupLesson, type Part } from './conjugationTables';
import { spokenPerson } from './formAsk';
import { isAdjectives, isPhrases, pl, sg } from './lessonKeys';
import { DEFINITE_ROWS, isDefinite } from './norwegian/definitePhrases';
import { phraseRung } from './phraseGroups';
import { tenseGroups, type ModelVerb } from './verbGroups';
import type { TableVerb } from './verbTables';

/**
 * The table a lesson shows with what's known beside what's new, its last column on the tint (the owner's choice from mocks, 26
 * December 2026, over the new forms alone): a verb of each group with a row for each person, a noun of each kind with a row for
 * each case known, or for articles and adjectives a case in each column with a row for each kind of noun. A kind of
 * Norwegian or Japanese adjective has its forms down the side, and its table is this one even with nothing beside it.
 */
export interface LessonTable {
  columns: readonly { head: string; /** Its English. */ sub?: string; /** The head is a word of the language, not a case's name. */ spoken?: true }[];
  rows: readonly { head: string; /** The head as it's read out, where that says more. */ label?: string; /** The word it's shown with, or a spoken head's English. */ sub?: string; /** The head is a phrase of the language: "en bil". */ spoken?: true; cells: readonly (readonly TableLine[])[] }[];
  /** The columns to leave out where they don't all fit, the first to go first. Never the last column. */
  drop: readonly number[];
  /** The longest run of letters a row's head can't be broken in. */
  headLetters: number;
}
/** A line of a cell, with the parts to pick out. `noun`: the noun the phrase is of, which changes with it. `wraps`: a whole phrase, which can go over two lines. */
export interface TableLine { text: string; parts: readonly Part[]; noun?: true; wraps?: true }

const longest = (words: readonly string[]): number => Math.max(0, ...words.map((w) => w.length));

/** The table of a lesson that has something to set beside its own: undefined for one shown as a list, or as one verb alone. */
export function lessonTable(language: Language, lesson: GroupLesson): LessonTable | undefined {
  if (isDefinite(language, lesson.tense)) return definiteTable();
  if (isPhrases(lesson.tense)) return phraseTable(language, lesson);
  if (lesson.cases) return lesson.cases.length > 1 && lesson.beside.length ? nounTable(language, lesson) : undefined;
  return lesson.shape.rows.length > 1 && !lesson.shape.columns.length && (lesson.beside.length || isAdjectives(lesson.tense)) ? verbTable(language, lesson) : undefined;
}

const wordColumn = (v: Pick<TableVerb, 'entry' | 'meaning'>) => ({ head: v.entry, sub: v.meaning, spoken: true as const });

function verbTable(language: Language, lesson: GroupLesson): LessonTable {
  const verbs = [...lesson.beside, lesson.shown[0]];
  const rows = lesson.shape.rows.map(({ person, english, labels: [label] }): LessonTable['rows'][number] => ({
    ...(isAdjectives(lesson.tense) ? { head: person, ...(english ? { sub: english, spoken: true as const } : {}) } : { head: spokenPerson(label), label: person }),
    cells: verbs.map((v, at) => [{ text: v.cells[label][0], parts: [at === lesson.beside.length ? shownPart(language, lesson, 0, label) : besidePart(language, lesson, at, label)] }]),
  }));
  // "Before a noun" can go over two lines, but no person's name can.
  const heads = isAdjectives(lesson.tense) ? rows.flatMap((r) => (r.sub ? [r.head, r.sub] : r.head.split(' '))) : rows.map((r) => r.head);
  return { columns: verbs.map(wordColumn), rows, drop: lesson.beside.map((_, i) => i).reverse(), headLetters: longest(heads) };
}

function nounTable(language: Language, lesson: GroupLesson): LessonTable {
  const { tense, group, beside, besideGroups, shown, cases = [] } = lesson;
  const number = tense.endsWith('plural') ? pl : sg;
  const nouns = [...beside.map((v, i): ModelVerb => besideGroups[i].models.find((m) => m.entry === v.entry)!), group.models.find((m) => m.entry === shown[0].entry)!];
  return {
    columns: nouns.map(wordColumn),
    rows: cases.map((kase) => ({ head: kase, cells: nouns.map((m) => [{ text: m.from![number(kase)], parts: [nounPart(language, number(kase), m)] }]) })),
    drop: beside.map((_, i) => i).reverse(),
    headLetters: longest(cases),
  };
}

/** What to pick out in a model noun's form: the ending its group adds, and whatever changed before it. */
export function nounPart(language: Language, key: string, noun: ModelVerb): Part {
  const group = tenseGroups(language, key).find((g) => g.models.some((m) => m.entry === noun.entry));
  return changedFrom(noun.entry, noun.from![key], group?.ending);
}

function phraseTable(language: Language, { tense, cases = [] }: GroupLesson): LessonTable | undefined {
  const rung = phraseRung(language, tense);
  if (!rung) return undefined;
  const line = (row: (typeof rung.rows)[number], text: string, i: number): TableLine => {
    const was = row.forms.nominative[i];
    if (was === undefined) return { text, parts: [changedFrom(row.noun, text)], noun: true };
    const stem = [...rung.stems].sort((a, b) => b.length - a.length).find((s) => text.startsWith(s));
    return { text, parts: [text === was ? NOTHING : stem === undefined ? changedFrom(was, text) : { start: stem.length, end: text.length }] };
  };
  return {
    columns: cases.map((head) => ({ head })),
    rows: rung.rows.map((row) => ({ head: row.head, sub: row.noun, cells: cases.map((kase) => row.forms[kase].map((text, i) => line(row, text, i))) })),
    // The nominative is what the phrase is given in, so it stays longest beside the case known last.
    drop: [...cases.keys()].slice(1, -1).concat(cases.length > 1 ? [0] : []),
    headLetters: longest(rung.rows.flatMap((r) => [...r.head.split(' '), r.noun])),
  };
}

/** "En stor bil" beside "den store bilen", whose brackets are what the definite adds. */
function definiteTable(): LessonTable {
  const line = (marked: string): TableLine => {
    const parts: Part[] = [];
    const text = marked.replace(/\[(.+?)\]/g, (all, added: string, at: number) => { const start = at - parts.length * 2; parts.push({ start, end: start + added.length }); return added; });
    return { text, parts, wraps: true };
  };
  return {
    columns: [{ head: 'a' }, { head: 'the' }],
    rows: DEFINITE_ROWS.map(({ head, a, the }) => ({ head, ...(head === 'more' ? {} : { spoken: true as const }), cells: [[line(a)], [line(the)]] })),
    drop: [],
    headLetters: longest(DEFINITE_ROWS.map((r) => r.head)),
  };
}

/** The columns that fit in a table `room` letters wide, all as wide as the widest, by their places. */
export function columnsThatFit(table: LessonTable, room: number): number[] {
  let keep = table.columns.map((_, i) => i);
  const wide = () => keep.length * Math.max(...keep.map((i) => columnLetters(table, i)));
  for (const next of table.drop) if (wide() > room) keep = keep.filter((i) => i !== next);
  return keep;
}
/** A case's name is in smaller letters than a word. */
const CASE_NAME = 0.7;
/** How wide a column is, in letters: its longest form or its head, with one more before it. A kana or a kanji takes two. */
function columnLetters({ columns, rows }: LessonTable, at: number): number {
  const letters = (text: string) => [...text].reduce((n, ch) => n + (ch > '\u2e80' ? 2 : 1), 0);
  return 1 + Math.max(letters(columns[at].head) * (columns[at].spoken ? 1 : CASE_NAME), ...rows.flatMap((r) => r.cells[at].map((line) => letters(line.text))));
}
