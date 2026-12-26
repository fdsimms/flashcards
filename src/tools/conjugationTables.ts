import { formsOf, headword, patternOf } from '../core/forms';
import { isInDeck } from '../core/deckTree';
import { htmlToText } from '../core/html';
import { grammarPoint } from '../core/grammar';
import { isAdjective } from '../core/nounAnswer';
import { SKILL_TAG } from '../core/skillTag';
import type { Card, Note } from '../core/types';
import type { Language } from '../reader/api';
import { alsoSaid, beforeBlank, formBase, formLead, formNote, spokenPerson, taughtName } from './formAsk';
import { FORM_LABELS, frameSaying } from './frames';
import { englishPerson } from './personLabels';
import type { DrillStep, FramesStep, GrammarStep, TenseStep } from './skills';
import type { Asked } from './tenseCards';

/**
 * Conjugation tables: before a card first asks for a tense's forms in a sentence, the learner sees one verb's whole
 * table, fills in another verb's table, then types its forms in mixed order until each is right (ConjugationPractice.tsx). The card
 * waits for that, once per language and tense, one new table a day (tableHolds.ts). Practice only: nothing here rates a card or writes one.
 */

/** A tense's table: a row per person, a column per gender where the language's forms differ by it. Cells are the labels of Forms lines. */
export interface TableShape {
  columns: readonly string[];
  rows: readonly { person: string; labels: readonly string[] }[];
}

/** Fewer persons than this isn't a table worth filling: a participle, a command to one person, Norwegian's one form. */
const MIN_ROWS = 4;
export const FILL_VERBS = 1;
export const MIXED_PROMPTS = 6;

/** Polish's past names only the first and third persons in the Forms field: the rest are made from those, the same way for every verb. */
const POLISH_PAST: TableShape = {
  columns: ['Man', 'Woman'],
  rows: [
    { person: 'I', labels: ['ja (m)', 'ja (f)'] },
    { person: 'you', labels: ['ty (m)', 'ty (f)'] },
    { person: 'he / she', labels: ['on', 'ona'] },
    { person: 'we', labels: ['my (m)', 'my (f)'] },
    { person: 'you all', labels: ['wy (m)', 'wy (f)'] },
    { person: 'they', labels: ['oni', 'one'] },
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

/** The persons a tense's Forms lines name, in the order the fill writes them. */
function labelsOf(language: Language, tense: string): string[] {
  return (FORM_LABELS[language] ?? []).flatMap((key) => {
    const [group, label] = key.split(' · ');
    return group === tense && label ? [label] : [];
  });
}

/** A tense's table in a language, or undefined where it has none (Japanese, a participle, a command). */
export function tableShape(language: Language, tense: string): TableShape | undefined {
  if (language === 'ja') return undefined;
  if (language === 'pl' && tense === 'past') return POLISH_PAST;
  const labels = labelsOf(language, tense);
  if (labels.length < MIN_ROWS) return undefined;
  // Greek's θα stands right before each blank (`tableLead`); que goes before the person ("que yo (I)").
  const row = (label: string) => `${tableLead(language, tense) ? spokenPerson(label) : beforeBlank(language, tense, label)} (${englishPerson(language, label)})`;
  return { columns: [], rows: labels.map((label) => ({ person: row(label), labels: [label] })) };
}

/** The word printed right before each blank of a tense's table: Greek's θα or να, which its forms are written with. */
export const tableLead = (language: Language, tense: string): string | undefined => {
  const lead = formLead(language, tense);
  return lead === 'que' ? undefined : lead;
};

/** What a tense's practice is headed: "Future with θα", "Present subjunctive". */
export const tableTitle = (language: Language, tense: string): string => {
  const name = taughtName(language, tense);
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/** A verb with its whole table: each label's accepted answers, the first shown. */
export interface TableVerb {
  noteId: string;
  entry: string;
  meaning: string;
  cells: Record<string, readonly string[]>;
  /** The form its lesson makes this tense from, with its name: "Simple past", "μετάνιωσα". */
  base?: { name: string; form: string };
  /** What to type in each cell, where it's more than the verb (`formNote`). */
  note?: string;
}

export interface Table {
  shape: TableShape;
  /** The verb whose table is shown filled in. */
  example: TableVerb;
  /** The verbs whose tables are filled in by the learner. */
  fill: readonly TableVerb[];
}

/** A note's table in a tense: undefined unless every cell has a form. `regular` is false with any irregular form in it. */
export function tableVerb(note: Note, language: Language, tense: string): (TableVerb & { regular: boolean }) | undefined {
  const shape = tableShape(language, tense);
  if (!shape || note.tags.includes(SKILL_TAG) || !note.fields.Forms || isAdjective(note)) return undefined;
  const lines = new Map(formsOf(note).forms.filter((f) => f.group === tense).map((f) => [f.label, f]));
  const cells: Record<string, readonly string[]> = {};
  let regular = true;
  for (const label of shape.rows.flatMap((r) => r.labels)) {
    const made = language === 'pl' && tense === 'past' ? POLISH_MADE[label] : undefined;
    const form = lines.get(made ? made.from : label);
    if (!form || (made?.drop && !form.answers.every((a) => a.endsWith(made.drop)))) return undefined;
    if (form.irregular) regular = false;
    cells[label] = made ? form.answers.map((a) => `${a.slice(0, a.length - made.drop.length)}${made.add}`) : form.answers;
  }
  const entry = headword(note);
  if (!entry) return undefined;
  const first = shape.rows[0].labels[0];
  const typing = formNote(language, { tense, person: first, entry, answers: cells[first] });
  const from = formBase(language, tense);
  const base = from && formsOf(note).forms.find((f) => f.key === from.key)?.answers[0];
  return {
    noteId: note.id, entry, meaning: htmlToText(note.fields.Meaning ?? '').replace(/\s+/g, ' ').trim(), cells, regular,
    ...(base ? { base: { name: from.name, form: base } } : {}), ...(typing ? { note: typing } : {}),
  };
}

/**
 * The verbs a tense's tables use, from the deck: studied regular ones only, so the practice never asks for a new word,
 * of the commonest pattern (VerbClass) among them so the filled table works like the one shown. The same verbs each
 * time. Undefined with fewer than two, which holds nothing back.
 */
export function conjugationTable(notes: Iterable<Note>, cards: Iterable<Pick<Card, 'noteId' | 'suspended' | 'retired' | 'sched'>>, deck: string, language: Language, tense: string): Table | undefined {
  const shape = tableShape(language, tense);
  if (!shape) return undefined;
  const studied = new Set<string>();
  for (const c of cards) if (!c.suspended && !c.retired && c.sched.state !== 0) studied.add(c.noteId);
  const verbs = [...notes]
    .filter((n) => studied.has(n.id) && isInDeck(n.deck, deck))
    .flatMap((n) => {
      const verb = tableVerb(n, language, tense);
      return verb?.regular ? [{ verb, pattern: patternOf(n) }] : [];
    })
    .sort((a, b) => a.verb.noteId.localeCompare(b.verb.noteId));
  const counts = new Map<string, number>();
  for (const v of verbs) counts.set(v.pattern, (counts.get(v.pattern) ?? 0) + 1);
  const common = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  const ordered = [...verbs.filter((v) => v.pattern === common), ...verbs.filter((v) => v.pattern !== common)].map((v) => v.verb);
  return ordered.length < 2 ? undefined : { shape, example: ordered[0], fill: ordered.slice(1, 1 + FILL_VERBS) };
}

/** How much of each of a verb's forms stays the same, so the table can color what changes. */
export function stemLength(verb: TableVerb): number {
  const forms = Object.values(verb.cells).map((a) => a[0]);
  let n = 0;
  while (forms.every((f) => n < f.length && f[n] === forms[0][n])) n++;
  return n;
}

/** What a cell is checked against (`checkTense`), so a table takes the same answers as the tense's card. */
export function cellAsk(language: Language, tense: string, verb: TableVerb, label: string): Asked {
  const answers = [...verb.cells[label], ...alsoSaid(language, tense, label, verb.entry)];
  const lead = formLead(language, tense);
  return {
    answers,
    // The verb's other cells, so typing one is called wrong, never almost.
    otherForms: Object.entries(verb.cells).flatMap(([name, forms]) => (forms[0] === answers[0] ? [] : forms.map((text) => ({ text, name })))),
    person: spokenPerson(label),
    entry: verb.entry,
    ...(lead ? { lead } : {}),
  };
}

export interface MixedPrompt {
  verb: TableVerb;
  person: string;
  asked: Asked;
}

/** A cell of a verb's table, as `mixedPrompts` is told which were missed while filling it in. */
export const cellKey = (verb: TableVerb, label: string): string => `${verb.noteId}|${label}`;

/**
 * The forms of the filled verbs in no order: each cell at most once, `count` of them. A cell missed or left empty in its
 * table is always one, even past `count`.
 */
export function mixedPrompts(language: Language, tense: string, table: Table, missed: ReadonlySet<string> = new Set(), random: () => number = Math.random, count = MIXED_PROMPTS): MixedPrompt[] {
  const all = table.fill.flatMap((verb) => table.shape.rows.flatMap((row) => row.labels.map((label, i) => ({
    missed: missed.has(cellKey(verb, label)),
    prompt: {
      verb,
      person: table.shape.columns.length ? `${row.person} (${table.shape.columns[i].toLowerCase()})` : row.person,
      asked: cellAsk(language, tense, verb, label),
    } as MixedPrompt,
  }))));
  const shuffle = <T,>(list: T[]): T[] => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  shuffle(all);
  const must = all.filter((c) => c.missed);
  const rest = all.filter((c) => !c.missed).slice(0, Math.max(0, count - must.length));
  return shuffle([...must, ...rest]).map((c) => c.prompt);
}

/** The mixed forms still to type, after the first was answered: one not typed right comes back after the others. */
export const afterMixed = <T,>(queue: readonly T[], right: boolean): T[] =>
  right ? queue.slice(1) : [...queue.slice(1), ...queue.slice(0, 1)];

// ==== What waits for a table ====

export const tableKey = (language: Language, tense: string): string => `${language}|${tense}`;

/** The tense a card's drill asks verbs in, where that tense has a table: a tense card's, a grammar point's first, a frame's. */
export function tableTense(step: DrillStep, language: Language): string | undefined {
  const tenses = step.group === 'tenses' ? [(step as TenseStep).tense]
    : step.group === 'grammar' ? grammarPoint((step as GrammarStep).point)?.forms ?? []
    : step.group === 'frames' ? [frameSaying(language, (step as FramesStep).frame)?.pattern.form?.split(' · ')[0] ?? '']
    : [];
  return tenses.find((t) => !!tableShape(language, t));
}
