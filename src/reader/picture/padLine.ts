// How big a sentence is on the tutor's notepad, a slip for each word with what it means under it (PlayPad.tsx): as big as it can be and
// still fit, the meanings left out before it gets too small to read. Pure, so it's tested.
import type { Word } from '../api';

export interface PadWord { text: string; gloss: string }
/** The words of a line: what goes between them isn't on a slip, and neither is what a name means. */
export const padWords = (words: readonly Word[]): PadWord[] => words.flatMap((w) => (/[\p{L}\p{N}]/u.test(w.text) ? [{ text: w.text.trim(), gloss: w.status === 'name' ? '' : brief(w.gloss ?? w.parts ?? '') }] : []));
/** The first meaning of a word, short enough for a slip. */
const brief = (gloss: string): string => (gloss.replace(/\([^)]*\)/g, '').trim() || gloss.replace(/[()]/g, '')).split(/[;,/]/)[0]!.trim();

/** The room round a word and the least a slip is wide, as `Slip` (PadView.tsx) has them, in parts of the word's size, and its edge. */
export const SLIP = { sides: 0.36, least: 1.8, edge: 2 } as const;
const THAI_LINE = 1.45, GLOSS_LINE = 1.25, LETTER = 0.62, GLOSS_LETTER = 0.54;
/** Thai's marks over and under a letter take no width. */
const letters = (text: string): number => [...text].filter((ch) => !/\p{M}/u.test(ch)).length;

export interface PadLine { size: number; glossed: boolean; gap: number }
/** `wide` and `tall`: the room there is. `small`: the size the meanings are written in. */
export function fitLine(words: readonly PadWord[], { wide, tall, small }: { wide: number; tall: number; small: number }): PadLine {
  const fits = (size: number, glossed: boolean, gap: number): boolean => {
    const sizes = words.map((w) => Math.max(Math.max(letters(w.text) * size * LETTER, glossed ? w.gloss.length * small * GLOSS_LETTER : 0) + 2 * (size * SLIP.sides + SLIP.edge), size * SLIP.least));
    let rows = 1, at = 0;
    for (const w of sizes) { if (w > wide) return false; if (at && at + gap + w > wide) { rows++; at = w; } else at += (at ? gap : 0) + w; }
    return rows * (size * THAI_LINE + (glossed ? small * GLOSS_LINE : 0) + 2 * SLIP.edge) + (rows - 1) * gap <= tall;
  };
  const gap = wide * 0.02;
  for (const glossed of [true, false]) for (let size = small * 2; size >= small * (glossed ? 1.3 : 0.8); size *= 0.93) if (fits(size, glossed, gap)) return { size, glossed, gap };
  return { size: small * 0.8, glossed: false, gap: gap / 2 };
}
