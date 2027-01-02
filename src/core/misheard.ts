import { canonicalText } from './letters';
import type { DiffKind, DiffPart, TypedComparison } from './typedCompare';

/** A word Claude took the phone to have written down wrong, and the word it took it for: empty when it couldn't tell, and left it out of the correction. */
export interface Misheard {
  wrote: string;
  said: string;
}

/** Where `word` is in `parts`, at the first place where something differs, or null. */
function spotOf(parts: readonly DiffPart[], word: string, taken: readonly [number, number][]): [number, number] | null {
  if (!word) return null;
  const text = parts.map((p) => p.text).join('');
  for (let from = text.indexOf(word); from >= 0; from = text.indexOf(word, from + 1)) {
    const to = from + word.length;
    if (taken.some(([a, b]) => from < b && to > a)) continue;
    let at = 0;
    for (const p of parts) {
      const [a, b] = [at, at + p.text.length];
      at = b;
      if (p.kind !== 'same' && a < to && b > from) return [from, to];
    }
  }
  return null;
}

/** `parts` with each of `words` marked as a guess, all of it: one letter of a word in a color of its own can't be read. */
function guessed(parts: readonly DiffPart[], words: readonly string[], kind: DiffKind): DiffPart[] {
  const spots: [number, number][] = [];
  for (const w of words) {
    const spot = spotOf(parts, canonicalText(w).trim(), spots);
    if (spot) spots.push(spot);
  }
  if (!spots.length) return [...parts];
  const out: DiffPart[] = [];
  let at = 0;
  for (const p of parts) {
    const [a, b] = [at, at + p.text.length];
    at = b;
    const cuts = [...new Set([a, b, ...spots.flat().filter((x) => x > a && x < b)])].sort((x, y) => x - y);
    for (let i = 0; i < cuts.length - 1; i++) {
      const inside = spots.some(([s, e]) => cuts[i] >= s && cuts[i + 1] <= e);
      const text = p.text.slice(cuts[i] - a, cuts[i + 1] - a), last = out.at(-1);
      if (!inside) out.push({ text, kind: p.kind });
      else if (last?.guess && !spots.some(([s]) => s === cuts[i])) out[out.length - 1] = { ...last, text: last.text + text };
      else out.push({ text, kind, guess: true });
    }
  }
  return out;
}

/**
 * A corrected line with the words the phone probably misheard told apart from the learner's own mistakes, so a screen
 * can draw them in a color of their own: they may well have said those right.
 */
export function withGuesses(comparison: TypedComparison, misheard: readonly Misheard[] | undefined): TypedComparison {
  if (!misheard?.length) return comparison;
  return {
    ...comparison,
    typed: guessed(comparison.typed, misheard.map((m) => m.wrote), 'extra'),
    expected: guessed(comparison.expected, misheard.map((m) => m.said), 'missing'),
  };
}
