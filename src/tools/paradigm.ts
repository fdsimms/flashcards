import { headword, type WordForm } from '../core/forms';
import { htmlToText } from '../core/html';
import { NOUN_NUMBERS, paradigmForms, type ParadigmKind } from '../core/paradigm';
import type { Note } from '../core/types';
import type { Language } from '../reader/api';
import { personLabel } from './personLabels';
import { tenseTitle } from './tenseCards';

/** A word's whole table (WordTableSheet.tsx), from its card's Grammar box: every tense of a verb, every case of a noun. */

export interface ParadigmCell { text: string; irregular: boolean }

export interface ParadigmSection {
  /** A verb's tense. A noun's rows name their own cases. */
  title?: string;
  /** "Singular" and "Plural" for a noun; none where a row has one form. */
  columns: string[];
  rows: { name: string; cells: ParadigmCell[] }[];
}

export interface Paradigm {
  kind: ParadigmKind;
  entry: string;
  meaning: string;
  sections: ParadigmSection[];
}

const capitalized = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const cellOf = (f: WordForm | undefined): ParadigmCell => ({ text: f?.answers.join(', ') ?? '', irregular: !!f?.irregular });
const groupsOf = (forms: readonly WordForm[]) => [...new Set(forms.map((f) => f.group))];

function nounSections(language: Language, forms: readonly WordForm[], entry: string): ParadigmSection[] {
  const numbered = forms.filter((f) => NOUN_NUMBERS.includes(f.label));
  const lines = new Map(numbered.map((f) => [f.key, f]));
  // The singular the word itself is, which a note's Forms may leave out: the nominative, or Norwegian's indefinite.
  const own = language === 'nb' ? 'indefinite' : ['genitive', 'accusative', 'dative'].some((g) => numbered.some((f) => f.group === g)) ? 'nominative' : undefined;
  const key = `${own} · singular`;
  if (own && !lines.has(key) && numbered.some((f) => f.label === 'singular')) lines.set(key, { key, group: own, label: 'singular', answers: [entry] });
  const columns = NOUN_NUMBERS.filter((n) => [...lines.values()].some((f) => f.label === n));
  const groups = groupsOf([...lines.values()]).sort((a, b) => Number(b === own) - Number(a === own));
  const grid: ParadigmSection = {
    columns: columns.map(capitalized),
    rows: groups.map((g) => ({ name: capitalized(g), cells: columns.map((n) => cellOf(lines.get(`${g} · ${n}`))) })),
  };
  // A line that is neither number is still one the note lists.
  const rest = forms.filter((f) => !NOUN_NUMBERS.includes(f.label));
  return rest.length ? [grid, { columns: [], rows: rest.map((f) => ({ name: capitalized(`${f.group} ${f.label}`), cells: [cellOf(f)] })) }] : [grid];
}

const verbSections = (language: Language, forms: readonly WordForm[]): ParadigmSection[] =>
  groupsOf(forms).map((group) => ({
    title: tenseTitle(language, group),
    columns: [],
    rows: forms.filter((f) => f.group === group).map((f) => ({ name: personLabel(language, f.label), cells: [cellOf(f)] })),
  }));

export function paradigm(note: Note, language: Language): Paradigm | undefined {
  const found = paradigmForms(note);
  if (!found) return undefined;
  const entry = headword(note);
  return {
    kind: found.kind,
    entry,
    meaning: htmlToText(note.fields.Meaning ?? '').replace(/\s+/g, ' ').trim(),
    sections: found.kind === 'declension' ? nounSections(language, found.forms, entry) : verbSections(language, found.forms),
  };
}
