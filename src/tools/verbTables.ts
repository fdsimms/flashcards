import type { Language } from '../reader/api';
import { beforeBlank, formBase, formLead, formNote, spokenPerson, taughtName } from './formAsk';
import { adjectiveRows, adjectivesTitle, lessonLines } from './adjectiveRows';
import { DEFINITE_TITLE, isDefinite } from './norwegian/definitePhrases';
import { inLesson, isAdjectives, isCaseForm } from './lessonKeys';
import { englishPerson } from './personLabels';
import type { TenseVerb } from './tenseCards';
import { modelForms, tenseGroups, tenseLabels, type VerbGroup } from './verbGroups';

/** A verb's whole table in a tense, as its group's lesson shows it and the practice has it filled in (conjugationTables.ts). */

/** A tense's table: a row per person, a column per gender where the language's forms differ by it. Cells are the labels of Forms lines. */
export interface TableShape {
  columns: readonly string[];
  /** `person` is how the row is named; empty for a tense with one form for everyone, whose verbs are the rows instead. */
  rows: readonly {
    person: string;
    labels: readonly string[];
    /** Who says each column's form, where one is asked by itself: the row and the column's names together don't read ("he / she (woman)"). */
    said?: readonly string[];
    /** What `person` is in English, where it's a phrase of the language ("en bil"). */
    english?: string;
    /** The word as the dictionary has it: shown in the table, never typed. */
    given?: true;
  }[];
}

/** Polish's past names only the first and third persons in the Forms field: the rest are made from those, the same way for every verb. */
const POLISH_PAST: TableShape = {
  columns: ['Man', 'Woman'],
  rows: [
    { person: 'I', labels: ['ja (m)', 'ja (f)'], said: ['I (man)', 'I (woman)'] },
    { person: 'you', labels: ['ty (m)', 'ty (f)'], said: ['you (man)', 'you (woman)'] },
    { person: 'he / she', labels: ['on', 'ona'], said: ['he', 'she'] },
    { person: 'we', labels: ['my (m)', 'my (f)'], said: ['we (men or mixed)', 'we (women)'] },
    { person: 'you all', labels: ['wy (m)', 'wy (f)'], said: ['you all (men or mixed)', 'you all (women)'] },
    { person: 'they', labels: ['oni', 'one'], said: ['they (men or mixed)', 'they (women)'] },
  ],
};
/** Each made label: the line it comes from, the letters taken off its end, and the ones put on (grałem → grałeś, grali → graliśmy). */
const POLISH_MADE: Record<string, { from: string; drop: string; add: string }> = {
  'ty (m)': { from: 'ja (m)', drop: 'm', add: 'ś' },
  'ty (f)': { from: 'ja (f)', drop: 'm', add: 'ś' },
  'my (m)': { from: 'oni', drop: '', add: 'śmy' },
  'my (f)': { from: 'one', drop: '', add: 'śmy' },
  'wy (m)': { from: 'oni', drop: '', add: 'ście' },
  'wy (f)': { from: 'one', drop: '', add: 'ście' },
};
const isPolishPast = (language: Language, tense: string): boolean => language === 'pl' && tense === 'past';

/** The table of a tense whose verbs are taught in groups, or undefined for any other. */
export function tableShape(language: Language, tense: string): TableShape | undefined {
  if (!tenseGroups(language, tense).length) return undefined;
  if (isPolishPast(language, tense)) return POLISH_PAST;
  if (isAdjectives(tense)) return { columns: [], rows: adjectiveRows(tense).map(({ label, head, english, keys }) => ({ person: head, labels: [label], ...(english ? { english } : {}), ...(keys.length ? {} : { given: true as const }) })) };
  const labels = tenseLabels(language, tense);
  if (labels.length === 1) return { columns: [], rows: [{ person: '', labels }] };
  // Greek's θα stands right before each blank (`tableLead`); que goes before the person ("que yo (I)").
  const row = (label: string) => {
    const english = englishPerson(language, label);
    return english ? `${tableLead(language, tense) ? spokenPerson(label) : beforeBlank(language, tense, label)} (${english})` : label;
  };
  return { columns: [], rows: labels.map((label) => ({ person: row(label), labels: [label] })) };
}

/** The forms to learn: every row's but the word's own. */
export const shapeLabels = (shape: TableShape): string[] => shape.rows.flatMap((r) => (r.given ? [] : r.labels));

/** The word printed right before each blank of a tense's table: Greek's θα or να, which its forms are written with. */
export const tableLead = (language: Language, tense: string): string | undefined => {
  const lead = formLead(language, tense);
  return lead === 'que' ? undefined : lead;
};

/** What a tense is headed: "Future with θα", "Present subjunctive". */
export const tableTitle = (language: Language, tense: string): string => {
  if (isAdjectives(tense)) return adjectivesTitle(tense);
  if (isDefinite(language, tense)) return DEFINITE_TITLE;
  const name = taughtName(language, tense);
  return name.charAt(0).toUpperCase() + name.slice(1);
};
/** What a group's lesson is headed: "Present: -ir verbs", "Genitive plural: -a and -o nouns". */
export const groupTitle = (language: Language, tense: string, group: Pick<VerbGroup, 'name' | 'title'>): string =>
  group.title ?? (group.name ? `${tableTitle(language, tense)}: ${group.name}` : tableTitle(language, tense));

/** Words with the hyphens that open an ending ("-ar") kept on its line, where a line would otherwise break after one. */
export const wholeEndings = (text: string): string => text.replace(/(^|[\s(])-(?=\p{L})/gu, '$1\u2011');

/** A verb with its table: each label's accepted answers, the first shown. */
export interface TableVerb {
  noteId: string;
  entry: string;
  meaning: string;
  cells: Record<string, readonly string[]>;
  /** The form its lesson makes this tense from, with its name: "Simple past", "μετάνιωσα". */
  base?: { name: string; form: string };
  /** What to type in each cell, where it's more than the verb (`formNote`). */
  note?: string;
  /** Its forms as the note has them, for telling its group. None for a group's model verb. */
  forms: TenseVerb['forms'];
  /** A phrase of the articles and adjectives drill (phraseLessons.ts): the case it's asked in, and what it is in the others. */
  phrase?: { kase: string; others: readonly { text: string; name: string }[] };
}

/** The cells of a tense a verb's forms fill, the Polish past's made ones with them, and an adjective's own (`entry`). A cell it has no form for is left out. */
function cellsOf(language: Language, tense: string, shape: TableShape, entry: string, answersFor: (label: string) => readonly string[] | undefined): Record<string, readonly string[]> {
  const cells: Record<string, readonly string[]> = Object.fromEntries(shape.rows.flatMap((row) => (row.given ? [[row.labels[0], [entry]]] : [])));
  for (const label of shapeLabels(shape)) {
    const made = isPolishPast(language, tense) ? POLISH_MADE[label] : undefined;
    const answers = answersFor(made ? made.from : label);
    if (!answers?.length || (made?.drop && !answers.every((a) => a.endsWith(made.drop)))) continue;
    cells[label] = made ? answers.map((a) => `${a.slice(0, a.length - made.drop.length)}${made.add}`) : answers;
  }
  return cells;
}

/** A verb's table with the forms it has in a tense, or undefined with none: some verbs have only a third person. */
export function tableVerb(verb: TenseVerb, language: Language, tense: string): TableVerb | undefined {
  const shape = tableShape(language, tense);
  if (!shape || !!verb.adjective !== isAdjectives(tense)) return undefined;
  const noun = isCaseForm(tense);
  const lines = new Map(lessonLines(tense, verb.forms).filter((f) => inLesson(f, tense)).map((f) => [noun ? f.key : f.label, f.answers]));
  const cells = cellsOf(language, tense, shape, verb.entry, (label) => lines.get(label));
  const first = shapeLabels(shape).find((label) => cells[label]);
  if (!first) return undefined;
  const typing = formNote(language, { tense, person: first, entry: verb.entry, answers: cells[first] });
  const from = formBase(language, tense);
  const base = from && verb.forms.find((f) => f.key === from.key)?.answers[0];
  // A noun is shown as the word itself, where its Entry has more with it ("ten ptak").
  const word = noun ? verb.forms.find((f) => f.key === 'nominative · singular')?.answers[0] : undefined;
  return {
    noteId: verb.noteId, entry: word ?? verb.entry, meaning: verb.meaning, cells, forms: verb.forms,
    ...(base ? { base: { name: from.name, form: base } } : {}), ...(typing ? { note: typing } : {}),
  };
}

/** The same, for a verb that has every form of the table. */
export function completeVerb(verb: TenseVerb, language: Language, tense: string): TableVerb | undefined {
  const table = tableVerb(verb, language, tense);
  return table && shapeLabels(tableShape(language, tense)!).every((label) => table.cells[label]) ? table : undefined;
}

/** A group's model verb with the table its rule gives it. */
export function modelVerb(language: Language, tense: string, group: VerbGroup, index: number): TableVerb {
  const forms = modelForms(language, tense, group, index);
  const { entry, meaning } = group.models[index];
  return { noteId: '', entry, meaning, cells: cellsOf(language, tense, tableShape(language, tense)!, entry, (label) => forms[label]), forms: [] };
}
