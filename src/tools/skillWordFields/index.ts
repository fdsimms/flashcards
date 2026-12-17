import type { Language } from '../../reader/api';
import { DE_WORD_FIELDS } from './de';
import { EL_WORD_FIELDS } from './el';
import { ES_WORD_FIELDS } from './es';
import { FR_WORD_FIELDS } from './fr';
import { JA_WORD_FIELDS } from './ja';
import { NB_WORD_FIELDS } from './nb';
import { PL_WORD_FIELDS } from './pl';
import { RU_WORD_FIELDS } from './ru';
import { TH_WORD_FIELDS } from './th';

/**
 * The fields a skill word is written with beyond Entry, Meaning, Language and PartOfSpeech: its example sentence and
 * translation, Register, and the grammar fields its part of speech needs (Gender and Plural for a noun, KanaReading
 * and Transliteration where the language wants them), by Entry. Without them a word the skill adds would be a thin note
 * that `lint_notes` flags (the house style, server/mcp/franki_mcp/omnilanguage.py, makes Context and Register required).
 * `wordDraft` (skillWords.ts) merges them in; `tests/tools/skillWords.test.ts` fails when a skill word has none.
 */
export const SKILL_WORD_FIELDS: Partial<Record<Language, Record<string, Record<string, string>>>> = {
  de: DE_WORD_FIELDS, el: EL_WORD_FIELDS, es: ES_WORD_FIELDS, fr: FR_WORD_FIELDS, ja: JA_WORD_FIELDS, nb: NB_WORD_FIELDS, pl: PL_WORD_FIELDS, ru: RU_WORD_FIELDS, th: TH_WORD_FIELDS,
};
