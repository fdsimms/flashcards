import { isOmnilanguage, speechLangFor } from '../../core/cards';
import { formsOf, headword } from '../../core/forms';
import { htmlToText } from '../../core/html';
import { splitForm } from '../../core/nounAnswer';
import { SKILL_TAG } from '../../core/skillTag';
import type { Note } from '../../core/types';
import type { Language } from '../../reader/api';
import { tenseVerbOf } from '../tenseCards';
import { completeVerb, shapeLabels, tableShape, type TableShape, type TableVerb } from '../verbTables';
import type { CaseGuide, CaseName } from './types';

/**
 * The learner's own words in the grammar book's tables: the forms a page is about, read from each note's Forms field,
 * so an ending is seen on words being studied. Shown only: nothing here grades or writes a card.
 */

export type Count = 'singular' | 'plural';

export interface BookWord {
  noteId: string;
  word: string;
  meaning: string;
  /** The word with its stress mark, from its Stress field (Russian): shown in place of `word`, and never looked up or compared. */
  stressed?: string;
  kind: 'noun' | 'adjective' | 'verb';
  /** Being studied, or only in the deck. */
  studied: boolean;
  /** Each form by its Forms key ("genitive · singular"), the first answer the one shown. */
  forms: ReadonlyMap<string, readonly string[]>;
}

const plain = (html: string | undefined) => htmlToText(html ?? '').replace(/\s+/g, ' ').trim();
const CASES: ReadonlySet<string> = new Set<CaseName>(['nominative', 'genitive', 'dative', 'accusative', 'instrumental', 'locative', 'prepositional', 'vocative']);

/** A language's words with forms listed, the ones being studied first, then in the deck's order. */
export function bookWords(notes: Iterable<Note>, studied: ReadonlySet<string>, language: Language): BookWord[] {
  const out: BookWord[] = [];
  for (const note of notes) {
    if (!note.fields.Forms || !isOmnilanguage(note) || note.tags.includes(SKILL_TAG) || speechLangFor(note)?.split('-')[0] !== language) continue;
    const forms = new Map(formsOf(note).forms.filter((f) => !f.key.startsWith('field:')).map((f): [string, readonly string[]] => [f.key, f.answers]));
    const word = headword(note);
    if (!word || !forms.size) continue;
    const keys = [...forms.keys()];
    const declined = keys.some((k) => CASES.has(k.split(' · ')[0]));
    const kind = !declined ? 'verb' : keys.some((k) => / · (singular|plural)$/.test(k)) && !keys.some((k) => / · (masculine|feminine|neuter)/.test(k)) ? 'noun' : 'adjective';
    const stressed = plain(note.fields.Stress);
    out.push({ noteId: note.id, word, meaning: plain(note.fields.Meaning), ...(stressed ? { stressed } : {}), kind, studied: studied.has(note.id), forms });
  }
  return [...out.filter((w) => w.studied), ...out.filter((w) => !w.studied)];
}

/** A form with what changes from the word set apart, to color it: all stem where nothing changes. */
export function endingOf(word: string, form: string): { stem: string; ending: string } {
  if (form === word) return { stem: form, ending: '' };
  const { lead, stem, ending } = splitForm(word, form);
  // A form with nothing past the word's own letters (kobiet, of kobieta) has lost its ending: there is none to color.
  return word.startsWith(form) ? { stem: form, ending: '' } : { stem: lead + stem, ending };
}

export interface EndingRow { noteId: string; word: string; /** The word with its stress mark, where its note has one. */ stressed?: string; meaning: string; stem: string; ending: string; /** Every accepted form, the shown one first. */ answers: readonly string[] }

/** How many words a table of one case shows. */
export const ENDING_ROWS = 4;

/** What a noun's endings go by, near enough to show one of each: the end of the word, and whether it's a person or an animal (its accusative is its genitive). */
function patternOf(w: BookWord): 'a' | 'person' | 'thing' | 'neuter' | 'other' {
  if (/[aая]$/i.test(w.word) && !/мя$/i.test(w.word)) return 'a';
  if (/(o|e|ę|um|[оеё]|мя)$/i.test(w.word)) return w.forms.has('nominative · singular') ? 'neuter' : 'other';
  const [acc, gen] = [w.forms.get('accusative · singular')?.[0], w.forms.get('genitive · singular')?.[0]];
  if (!acc || !gen) return 'other';
  // A feminine noun ending in a consonant (noc, nocy; ночь, ночи) has an instrumental in -ą, or -ью in Russian.
  if (/(ą|ью)$/.test(w.forms.get('instrumental · singular')?.[0] ?? '')) return 'other';
  return acc === gen ? 'person' : 'thing';
}
const PATTERNS = ['a', 'person', 'thing', 'neuter', 'other'] as const;

/**
 * The words a case's table shows, one of each kind of noun first so the different endings are seen, and another set for
 * each `turn` ("Show other words"). Studied words where there are enough, else the deck's others with them. `more` is
 * whether another turn shows other words.
 */
export function endingRows(words: readonly BookWord[], name: CaseName, count: Count, turn = 0): { rows: EndingRow[]; more: boolean } {
  const key = `${name} · ${count}`;
  const having = words.filter((w) => w.kind === 'noun' && w.forms.has(key));
  const studied = having.filter((w) => w.studied);
  const pool = studied.length >= ENDING_ROWS ? studied : having;
  const groups = PATTERNS.map((p) => pool.filter((w) => patternOf(w) === p)).filter((g) => g.length);
  // The pool in the order it's shown: one of each kind, then the next of each, and so on.
  const order: BookWord[] = [];
  for (let i = 0; order.length < pool.length; i++) for (const g of groups) if (g[i]) order.push(g[i]);
  const turns = Math.max(1, Math.ceil(order.length / ENDING_ROWS));
  const from = (turn % turns) * ENDING_ROWS;
  const picked = order.slice(from, from + ENDING_ROWS);
  return {
    rows: picked.map((w) => {
      const answers = w.forms.get(key)!;
      return { noteId: w.noteId, word: w.word, ...(w.stressed ? { stressed: w.stressed } : {}), meaning: w.meaning, ...endingOf(w.word, answers[0]), answers };
    }),
    more: turns > 1,
  };
}

export interface CaseRow { guide: CaseGuide; stem: string; ending: string; answers: readonly string[] }

/** One noun in every case, in the order of `cases`: the ones its Forms list. */
export function caseTable(word: BookWord, cases: readonly CaseGuide[], count: Count): CaseRow[] {
  return cases.flatMap((guide) => {
    const answers = word.forms.get(`${guide.case} · ${count}`);
    return answers ? [{ guide, ...endingOf(word.word, answers[0]), answers }] : [];
  });
}

/** The nouns a page of every case can be shown on: ones with the whole singular listed first, then those that only have a plural. */
export const casePool = (words: readonly BookWord[]): BookWord[] => {
  const nouns = words.filter((w) => w.kind === 'noun');
  const studied = nouns.filter((w) => w.studied);
  const pool = studied.length >= ENDING_ROWS ? studied : nouns;
  return [...pool.filter((w) => w.forms.has('genitive · singular')), ...pool.filter((w) => !w.forms.has('genitive · singular'))];
};

/** An adjective's columns, and the Forms labels each reads: a neuter's own line where there is one, else the masculine's, whose form it shares. */
const ADJECTIVE_COLUMNS: readonly { name: string; labels: readonly string[] }[] = [
  { name: 'Masculine', labels: ['masculine'] },
  { name: 'Feminine', labels: ['feminine'] },
  { name: 'Neuter', labels: ['neuter', 'masculine'] },
  { name: 'Plural', labels: ['plural'] },
];
export const ADJECTIVE_HEAD = ADJECTIVE_COLUMNS.map((c) => c.name);
export interface AdjectiveRow { case: CaseName; cells: { stem: string; ending: string }[] }

/** An adjective in every case, for a table: undefined unless every cell has a form. */
export function adjectiveTable(word: BookWord, cases: readonly CaseGuide[]): AdjectiveRow[] | undefined {
  if (word.kind !== 'adjective') return undefined;
  const rows: AdjectiveRow[] = [];
  for (const { case: name } of cases) {
    if (name === 'vocative') continue; // the same as the nominative, so Forms doesn't list it
    const forms = ADJECTIVE_COLUMNS.map((c) => c.labels.flatMap((l) => word.forms.get(`${name} · ${l}`)?.[0] ?? [])[0]);
    if (forms.some((f) => !f)) return undefined;
    // The ending is what follows the letters every form shares, so the masculine's own -y is colored too.
    rows.push({ case: name, cells: forms.map((f) => ({ stem: f!, ending: '' })) });
  }
  const all = rows.flatMap((r) => r.cells.map((c) => c.stem));
  let n = 0;
  while (all.length && all.every((f) => n < f.length && f[n] === all[0][n])) n++;
  return rows.map((r) => ({ case: r.case, cells: r.cells.map((c) => ({ stem: c.stem.slice(0, n), ending: c.stem.slice(n) })) }));
}

/** Fewer than this isn't a table of persons: a participle, a command to one person, Norwegian's one form. */
const MIN_PERSONS = 4;

/**
 * A tense's table and the learner's verbs to show it on: the ones being studied first, and in each the regular ones, whose
 * table is the pattern. Undefined for a tense with no table of persons, and with no verb that has the whole of it.
 */
export function verbTables(notes: Iterable<Note>, studied: ReadonlySet<string>, language: Language, tense: string): { shape: TableShape; verbs: TableVerb[] } | undefined {
  const shape = tableShape(language, tense);
  if (!shape || shape.rows.length < MIN_PERSONS || language === 'ja') return undefined;
  const labels = new Set(shapeLabels(shape).map((l) => `${tense} · ${l}`));
  const found = [...notes]
    .filter((n) => isOmnilanguage(n) && speechLangFor(n)?.split('-')[0] === language)
    .flatMap((n) => { const verb = tenseVerbOf(n); return (verb && completeVerb(verb, language, tense)) ?? []; })
    .map((verb) => ({ verb, rank: (studied.has(verb.noteId) ? 0 : 2) + (verb.forms.some((f) => f.irregular && labels.has(f.key)) ? 1 : 0) }));
  return found.length ? { shape, verbs: found.sort((a, b) => a.rank - b.rank).map((f) => f.verb) } : undefined;
}
