import type { ReaderText, TextGrammar, Word } from './api';
import { heardIn, type Heard } from './heardLine';
import { phraseRange, type PhrasePick } from './phrase';

// Small lookups the reader's screen makes in the text it is showing.

/** The line a selected phrase was read in, with the phrase in bold; null when it runs across lines. */
export function phraseHeard(text: ReaderText, pick: PhrasePick): Heard | null {
  const { from, to } = phraseRange(pick);
  return from.line === to.line ? heardIn(text, from.line, [from.index, to.index]) : null;
}

/** The grammar the text was written to practice, as its chips list it. */
export function practicedGrammar(text: ReaderText): TextGrammar[] {
  return (text.grammar ?? []).filter((g) => g.role === 'practice');
}

/** The text's grammar point a word is marked with; null for a word with none, or one the text doesn't list. */
export function grammarOf(text: ReaderText, word: Word): TextGrammar | null {
  return word.grammar ? ((text.grammar ?? []).find((g) => g.id === word.grammar) ?? null) : null;
}

/** A word's meaning, from the first place the text glosses it; null when it never does. */
export function glossFor(text: ReaderText, word: string): string | null {
  for (const line of text.lines) for (const w of line.words) if (w.text === word && w.gloss) return w.gloss;
  return null;
}
