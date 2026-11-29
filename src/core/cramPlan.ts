import type { Language } from '../reader/api';
import { textKey, type Cram } from './cram';
import { wordKey, type ThemeWord } from './cramThemes';
import { headword } from './forms';
import { readerLanguageOf } from './leechHint';
import type { Note } from './types';

/**
 * Planning a new cram, step 2 (words and phrases): what the talking points just kept bring, as the
 * screen offers it to check. Pure, so it's tested; the screen adds the checked ones (tags the deck's
 * words, queues the new ones, keeps the frame sentences as phrases).
 */

/** A word a talking point needs that the deck lacks, as the server named it. */
export interface NewWord { word: string; english: string }

/**
 * The talking points' words worth offering: their deck words not already in the cram, then the new
 * words not already in the deck (by their word in `language`), already asked for, or repeated.
 */
export function planOffer(words: ThemeWord[], newWords: NewWord[], cram: Pick<Cram, 'requested'>, inCram: Note[], notes: Note[], language: Language): { words: ThemeWord[]; newWords: NewWord[] } {
  const have = new Set(inCram.map((n) => n.id));
  const seen = new Set<string>();
  const deckWords = words.filter((w) => !have.has(w.noteId) && !seen.has(w.noteId) && !!seen.add(w.noteId));
  const known = new Set(notes.filter((n) => readerLanguageOf(n) === language).map((n) => wordKey(headword(n))));
  const asked = new Set((cram.requested ?? []).map((r) => textKey(r.text)));
  const fresh = new Set<string>();
  const offered = newWords.filter((w) => {
    const key = wordKey(w.word);
    if (!key || !w.english || known.has(key) || asked.has(textKey(w.word)) || fresh.has(key)) return false;
    fresh.add(key);
    return true;
  });
  return { words: deckWords, newWords: offered };
}

/** The words step's button: "Add 12 and finish", or "Finish" with nothing checked. */
export const planFinishLabel = (checked: number): string => (checked ? `Add ${checked} and finish` : 'Finish');
