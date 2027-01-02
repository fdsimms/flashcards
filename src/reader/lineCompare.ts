// A line of the learner's against its correction, as How it went and a One-minute talk draw it. Pure, so it's tested;
// nothing here grades a card.
import { withGuesses } from '../core/misheard';
import { compareTyped, type DiffPart, type TypedComparison } from '../core/typedCompare';
import type { SituationFeedback } from './api';
import { onlyHesitation } from './hesitation';

const LETTER = /[\p{L}\p{N}\p{M}]/u;
/** Written without spaces, so a word's edges don't show. */
const JOINED = /[\p{Script=Thai}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const EDGES = /^[\s.,!?…、。]+|[\s.,!?…、。]+$/gu;
/** Sounds made while thinking in one language that are words in another: German "he" and "around", French "had". */
const WORDS = /^(?:er|um|eu)$/iu;

/** Whether `said` only says what's right beside it a second time, or is a sound made while thinking. */
function stumble(said: string, before: string, after: string): boolean {
  const word = said.replace(EDGES, '').toLocaleLowerCase();
  if (!word) return false;
  // Part of a word isn't a word said twice ("perrra").
  const edge = (a: string, b: string) => LETTER.test(a) && LETTER.test(b) && !JOINED.test(a + b);
  if (edge(before.slice(-1), said[0]) || edge(said.slice(-1), after[0] ?? '')) return false;
  if (onlyHesitation(word) && !WORDS.test(word)) return true;
  if (JOINED.test(word) && word.length < 2) return false;
  const [b, a] = [before, after].map((t) => t.replace(EDGES, '').toLocaleLowerCase());
  return b.endsWith(word) || a.startsWith(word);
}

/** The comparison with a word said twice while thinking, or an "um", drawn plain: that's how people talk, so it isn't struck out. */
export function withoutStumbles(comparison: TypedComparison): TypedComparison {
  const text = comparison.typed.map((p) => p.text).join('');
  let at = 0;
  const typed = comparison.typed.map((p): DiffPart => {
    const from = at;
    at += p.text.length;
    return p.kind === 'extra' && !p.guess && stumble(p.text, text.slice(0, from), text.slice(at)) ? { text: p.text, kind: 'same' } : p;
  });
  return { ...comparison, typed };
}

/** What they said against the correction: their own mistakes, the words the phone probably misheard, and the rest plain. */
export const lineComparison = (line: Pick<SituationFeedback['lines'][number], 'corrected' | 'misheard'>, own: string): TypedComparison =>
  withoutStumbles(withGuesses(compareTyped(line.corrected, own), line.misheard));
