import { cleanAnswer, formsOf, headword } from '../core/forms';
import { htmlToText } from '../core/html';
import type { Note } from '../core/types';
import type { Language } from '../reader/api';
import { CASE_LADDERS } from './caseCards';
import { personLabel } from './personLabels';
import { tenseTitle } from './tenseCards';

/**
 * The table Show forms opens after a typed form was missed (WordFormsSheet.tsx): a noun's cases, singular and plural,
 * or one tense of a verb, with the form asked and the form typed marked. Read from the note's Forms lines, so it shows
 * what the drill checked against.
 */

export interface FormCell { text: string; asked: boolean; typed: boolean }

export interface WordFormTable {
  entry: string;
  meaning: string;
  /** The tense, for a verb. A noun's rows name their own cases. */
  title?: string;
  /** "Singular" and "Plural" for a noun; none for a verb. */
  columns: string[];
  rows: { name: string; cells: FormCell[] }[];
}

const NUMBERS = ['singular', 'plural'];
const capitalized = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The table around the line `key` ("accusative · plural", "present · ty"), `typedKey` being the line the wrong answer
 * was, if it was one. Undefined with fewer than two forms to show, when a table would only repeat the answer.
 */
export function wordFormTable(note: Note, language: Language, key: string, typedKey?: string): WordFormTable | undefined {
  const forms = formsOf(note).forms.filter((f) => !f.key.startsWith('field:') && f.group);
  const asked = forms.find((f) => f.key === key);
  if (!asked) return undefined;
  const entry = headword(note);
  const cell = (k: string, text: string): FormCell => ({ text, asked: k === key, typed: k === typedKey && cleanAnswer(text) !== cleanAnswer(asked.answers[0]) });
  const head = { entry, meaning: htmlToText(note.fields.Meaning ?? '').replace(/\s+/g, ' ').trim() };
  const cases = CASE_LADDERS[language];
  if (cases?.includes(asked.group) && NUMBERS.includes(asked.label)) {
    const lines = new Map(forms.map((f) => [f.key, f.answers]));
    // The nominative singular is the word itself, which a note's Forms may leave out.
    if (!lines.has('nominative · singular') && entry) lines.set('nominative · singular', [entry]);
    const groups = [...new Set(['nominative', ...forms.map((f) => f.group)])]
      .filter((g) => cases.includes(g) && NUMBERS.some((n) => lines.has(`${g} · ${n}`)));
    const rows = groups.map((g) => ({ name: capitalized(g), cells: NUMBERS.map((n) => cell(`${g} · ${n}`, lines.get(`${g} · ${n}`)?.join(', ') ?? '')) }));
    return { ...head, columns: NUMBERS.map(capitalized), rows };
  }
  const tense = forms.filter((f) => f.group === asked.group);
  if (tense.length < 2) return undefined;
  return { ...head, title: tenseTitle(language, asked.group), columns: [], rows: tense.map((f) => ({ name: personLabel(language, f.label), cells: [cell(f.key, f.answers.join(', '))] })) };
}
