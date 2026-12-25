import { aspectPartners } from '../../core/aspectPairs';
import { aspectOfTags } from '../../core/aspectTags';
import type { Note } from '../../core/types';
import type { Language } from '../../reader/api';
import { bookWords, type BookWord } from './yourWords';

/**
 * "On your verbs" on Two verbs for one: both verbs of a pair in the learner's deck, side by side in each time. The pairs
 * are the ones the notes name (AspectPartner, src/core/aspectPairs.ts) and the forms are each note's own, so the table
 * says nothing the cards don't. Russian: the form shown for each time is the one a dictionary's reader would look for.
 */

/** One time, with each verb's form there; `perfective` is missing for now, which a whole action can't be. */
export interface PairRow { name: string; imperfective: string; perfective?: string }

export interface VerbPair {
  /** The imperfective verb's note, which the chip is for. */
  noteId: string;
  /** The verb the pair is picked by: the imperfective one. */
  word: string;
  meaning: string;
  imperfective: BookWord;
  perfective: BookWord;
  studied: boolean;
  rows: PairRow[];
}

const TIMES = [
  { name: 'Past', key: 'past · он' },
  { name: 'Now', key: 'present · я' },
  { name: 'Future', key: 'future · я' },
  { name: 'Do it!', key: 'imperative · ты' },
] as const;

function pairRows(imperfective: BookWord, perfective: BookWord): PairRow[] | undefined {
  const rows: PairRow[] = [];
  for (const { name, key } of TIMES) {
    const [a, b] = [imperfective.forms.get(key)?.[0], perfective.forms.get(key)?.[0]];
    if (name === 'Now') {
      if (!a) return undefined;
      rows.push({ name, imperfective: a });
    } else if (a && b) rows.push({ name, imperfective: a, perfective: b });
    // Some verbs have no command (мочь): the pair is still worth showing without that row, but not without a past and a future.
    else if (name !== 'Do it!') return undefined;
  }
  return rows;
}

/** The learner's pairs with both verbs' forms known, those with a verb being studied first. */
export function verbPairs(notes: readonly Note[], studied: ReadonlySet<string>, language: Language): VerbPair[] {
  const verbs = new Map(bookWords(notes, studied, language).filter((w) => w.kind === 'verb').map((w) => [w.noteId, w]));
  const partnerOf = aspectPartners(notes);
  const pairs = notes.flatMap((note): VerbPair[] => {
    if (aspectOfTags(note.tags) !== 'imperfective') return [];
    const imperfective = verbs.get(note.id);
    const perfective = verbs.get(partnerOf.get(note.id) ?? '');
    const rows = imperfective && perfective ? pairRows(imperfective, perfective) : undefined;
    return imperfective && perfective && rows
      ? [{ noteId: note.id, word: imperfective.word, meaning: imperfective.meaning, imperfective, perfective, studied: imperfective.studied || perfective.studied, rows }]
      : [];
  });
  return [...pairs.filter((p) => p.studied), ...pairs.filter((p) => !p.studied)];
}
