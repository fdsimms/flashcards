import { formsOf, type WordForm } from './forms';
import { htmlToText } from './html';
import type { Note } from './types';

/**
 * Whether a verb or a noun has a table to open from its card's Grammar box: the forms its Forms field lists
 * (the one-per-field Plural or Genitive are already on the card). The box's row and the sheet (tools/paradigm.ts)
 * both ask this.
 */
export type ParadigmKind = 'conjugation' | 'declension';

export const PARADIGM_TITLES: Record<ParadigmKind, string> = { conjugation: 'Conjugation table', declension: 'Declension table' };

/** A noun's two columns: a form labeled one of these goes in its table's grid. */
export const NOUN_NUMBERS = ['singular', 'plural'];

export function paradigmForms(note: Note): { kind: ParadigmKind; forms: WordForm[] } | undefined {
  const pos = htmlToText(note.fields.PartOfSpeech ?? '').trim().toLowerCase();
  const kind = pos === 'verb' ? 'conjugation' : pos === 'noun' ? 'declension' : undefined;
  if (!kind) return undefined;
  const forms = formsOf(note).forms.filter((f) => f.group && !f.key.startsWith('field:'));
  const tabled = kind === 'declension' ? forms.filter((f) => NOUN_NUMBERS.includes(f.label)) : forms;
  // One form alone is no table.
  return tabled.length >= 2 ? { kind, forms } : undefined;
}
