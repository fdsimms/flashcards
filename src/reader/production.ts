// Using the language yourself, checked by Claude on the server (docs/read-and-listen/architecture.md, Using
// the language): Check mine in Sentences, and what its check says, in words. Pure, so it's tested;
// nothing here grades a card or writes a note.
import type { TypedComparison } from '../core/typedCompare';
import type { WritingCheck } from './api';

/** The headline over a check: how it went, in plain words. */
export function verdictLine(check: WritingCheck): string {
  if (check.verdict === 'right') return "Right. This is how it's said.";
  if (check.verdict === 'wrong') return 'Not quite.';
  return check.notes.length > 1 ? `Almost. ${check.notes.length} things to fix.` : 'Almost. One thing to fix.';
}

/**
 * Whether a check is first shown without its correction, for one more try: the first check of a
 * piece of writing that has mistakes. Working a mistake out and fixing it oneself is what makes
 * the correction stick, which reading the fixed sentence doesn't ask for. The second check shows
 * everything whatever it finds, and so does Show the correction; a right answer has nothing to hold back.
 */
export function asksAnotherTry(check: WritingCheck, tries: number): boolean {
  return tries <= 1 && check.verdict !== 'right';
}

/**
 * Whether Sentences' Show asks first instead of showing the sentence: something was said or typed and
 * its words differ from the sentence written for it. It can still be right in other words, so Claude can
 * check it (and give hints, `asksAnotherTry`) before the written sentence gives the answer away. An
 * empty answer, or one with the sentence's own words, shows it at once.
 */
export function checksBeforeShowing(typed: string, comparison: TypedComparison): boolean {
  return typed.trim().length > 0 && !comparison.sameWords;
}
