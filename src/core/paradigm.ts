import { formsOf, type WordForm } from './forms';
import { htmlToText } from './html';
import type { Note } from './types';

/**
 * Whether a verb, a noun or an adjective has a table to open from its card's Grammar box: the forms its Forms field lists
 * (the one-per-field Plural or Genitive are already on the card). The box's row and the sheet (tools/paradigm.ts)
 * both ask this.
 */
export type ParadigmKind = 'conjugation' | 'declension';

export const PARADIGM_TITLES: Record<ParadigmKind, string> = { conjugation: 'Conjugation table', declension: 'Declension table' };

/** A noun's two columns: a form labeled one of these goes in its table's grid. */
export const NOUN_NUMBERS = ['singular', 'plural'];

/**
 * What an adjective's declension is listed by: a case, or Norwegian's indefinite and definite. A Japanese adjective's
 * forms (past, negative) are neither, and aren't a declension.
 */
const ADJECTIVE_GROUPS = ['nominative', 'genitive', 'dative', 'accusative', 'instrumental', 'locative', 'prepositional', 'vocative', 'indefinite', 'definite'];

export function paradigmForms(note: Note): { kind: ParadigmKind; noun: boolean; forms: WordForm[] } | undefined {
  const pos = htmlToText(note.fields.PartOfSpeech ?? '').trim().toLowerCase();
  const kind = pos === 'verb' ? 'conjugation' : pos === 'noun' || pos === 'adjective' ? 'declension' : undefined;
  if (!kind) return undefined;
  const forms = formsOf(note).forms.filter((f) => f.group && !f.key.startsWith('field:'));
  const tabled = pos === 'noun' ? forms.filter((f) => NOUN_NUMBERS.includes(f.label))
    : pos === 'adjective' ? forms.filter((f) => ADJECTIVE_GROUPS.includes(f.group))
    : forms;
  // One form alone is no table.
  return tabled.length >= 2 ? { kind, noun: pos === 'noun', forms } : undefined;
}
