import { checkAnswer, formsOf, headword, patternOf, type Verdict } from '../core/forms';
import { isInDeck } from '../core/deckTree';
import { htmlToText } from '../core/html';
import { grammarPoint } from '../core/grammar';
import { isAdjective } from '../core/nounAnswer';
import { SKILL_TAG } from '../core/skillTag';
import type { Card, Note } from '../core/types';
import type { Language } from '../reader/api';
import { FORM_LABELS, frameSaying } from './frames';
import { personLabel } from './personLabels';
import type { DrillStep, FramesStep, GrammarStep, TenseStep } from './skills';

/**
 * Conjugation tables: before a card first asks for a tense's forms in a sentence, the learner sees one verb's whole
 * table, fills in two more verbs' tables, then makes the forms in mixed order (ConjugationPractice.tsx). The card
 * waits for that, once per language and tense. Practice only: nothing here rates a card or writes one.
 */

/** A tense's table: a row per person, a column per gender where the language's forms differ by it. Cells are the labels of Forms lines. */
export interface TableShape {
  columns: readonly string[];
  rows: readonly { person: string; labels: readonly string[] }[];
}

/** Fewer persons than this isn't a table worth filling: a participle, a command to one person, Norwegian's one form. */
const MIN_ROWS = 4;
export const FILL_VERBS = 2;
export const MIXED_PROMPTS = 10;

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
  return { columns: [], rows: labels.map((label) => ({ person: personLabel(language, label), labels: [label] })) };
}

/** A verb with its whole table: each label's accepted answers, the first shown. */
export interface TableVerb {
  noteId: string;
  entry: string;
  meaning: string;
  cells: Record<string, readonly string[]>;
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
  return entry ? { noteId: note.id, entry, meaning: htmlToText(note.fields.Meaning ?? '').replace(/\s+/g, ' ').trim(), cells, regular } : undefined;
}

/**
 * The verbs a tense's tables use, from the deck: regular ones, of the commonest pattern (VerbClass) among them so the
 * filled tables work like the one shown, studied ones first. The same verbs each time. Undefined with fewer than two,
 * which holds nothing back.
 */
export function conjugationTable(notes: Iterable<Note>, cards: Iterable<Pick<Card, 'noteId' | 'suspended' | 'retired' | 'sched'>>, deck: string, language: Language, tense: string): Table | undefined {
  const shape = tableShape(language, tense);
  if (!shape) return undefined;
  const live = new Set<string>();
  const studied = new Set<string>();
  for (const c of cards) {
    if (c.suspended || c.retired) continue;
    live.add(c.noteId);
    if (c.sched.state !== 0) studied.add(c.noteId);
  }
  const verbs = [...notes]
    .filter((n) => live.has(n.id) && isInDeck(n.deck, deck))
    .flatMap((n) => {
      const verb = tableVerb(n, language, tense);
      return verb?.regular ? [{ verb, pattern: patternOf(n), studied: studied.has(n.id) }] : [];
    })
    .sort((a, b) => Number(b.studied) - Number(a.studied) || a.verb.noteId.localeCompare(b.verb.noteId));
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

export interface MixedPrompt {
  entry: string;
  meaning: string;
  person: string;
  answers: readonly string[];
  /** The verb's other forms, so typing one is called wrong. */
  others: string[];
}

/** The forms of the filled verbs in no order: each cell once before any repeats, at most `count`. */
export function mixedPrompts(table: Table, random: () => number = Math.random, count = MIXED_PROMPTS): MixedPrompt[] {
  const all = table.fill.flatMap((verb) => table.shape.rows.flatMap((row) => row.labels.map((label, i): MixedPrompt => ({
    entry: verb.entry,
    meaning: verb.meaning,
    person: table.shape.columns.length ? `${row.person} (${table.shape.columns[i].toLowerCase()})` : row.person,
    answers: verb.cells[label],
    others: Object.values(verb.cells).flatMap((a) => (a[0] === verb.cells[label][0] ? [] : [...a])),
  }))));
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, count);
}

export const checkCell = (typed: string, answers: readonly string[], others: string[] = []): Verdict => checkAnswer(typed, [...answers], others);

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
