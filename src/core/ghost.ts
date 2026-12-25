/**
 * How a skeleton draws a line of text (`Ghost`, src/ui/Ghost.tsx): the words are laid out unseen, so they take the room
 * they always do, and gray bars go over them. This is the part with something to get wrong: which of a style belongs
 * to the box and which to the words in it, and where each bar goes.
 */

/** The parts of a text style that are about its letters. The rest (margins, padding, flex, a width) place its box. */
const LETTERS = new Set([
  'color', 'fontFamily', 'fontFeatureSettings', 'fontSize', 'fontStyle', 'fontVariant', 'fontWeight', 'includeFontPadding', 'letterSpacing', 'lineHeight',
  'textAlign', 'textAlignVertical', 'textDecorationColor', 'textDecorationLine', 'textDecorationStyle', 'textShadowColor', 'textShadowOffset',
  'textShadowRadius', 'textTransform', 'userSelect', 'verticalAlign', 'writingDirection',
]);

/** A flattened text style in two: what goes on a box around the words, and what stays on the words. */
export function splitTextStyle<T extends object>(flat: T): { box: Partial<T>; words: Partial<T> } {
  const box: Partial<T> = {};
  const words: Partial<T> = {};
  for (const key of Object.keys(flat) as (keyof T & string)[]) (LETTERS.has(key) ? words : box)[key] = flat[key];
  return { box, words };
}

/** What a text's children say, for its length: its strings and numbers, and those in the elements among them. */
export function plainWords(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(plainWords).join('');
  if (typeof node === 'object' && node !== null && 'props' in node) return plainWords((node.props as { children?: unknown } | null)?.children);
  return '';
}

/** One gray bar, in points: how far down its line it starts, how tall and how round it is. */
export interface GhostBars {
  line: number;
  inset: number;
  height: number;
  round: number;
  /** Whether the words may take a second line. The last line is shorter than the rest. */
  wraps: boolean;
  /** The widths of the lines there may be between the first and the last, as shares of the widest. As many as there could be; the box cuts off the ones it has no room for. */
  between: number[];
}

/** A bar is about as tall as a capital with its descender, so it reads as a line of text and not as a box. */
const BAR = 0.72;
/** The font's own line box where a style sets none (iOS's system font). */
const NATURAL_LINE = 1.2;
/** The narrowest column text is set in here, in points: how many lines there could be is worked out from it. */
const NARROWEST = 110;
const RAGGED = [0.94, 0.88, 0.97, 0.9];

/** The bars over `words` set in this style. `scale` is the phone's text size, which the letters and their lines grow with. Null where there are no words. */
export function ghostBars(words: string, { fontSize = 14, lineHeight, numberOfLines, scale = 1 }: { fontSize?: number; lineHeight?: number; numberOfLines?: number; scale?: number }): GhostBars | null {
  if (!words.trim()) return null;
  const line = (lineHeight ?? fontSize * NATURAL_LINE) * scale;
  const height = Math.min(fontSize * scale * BAR, line);
  const wraps = numberOfLines !== 1 && (/\s/.test(words.trim()) || words.length > 12);
  const most = Math.min(numberOfLines || 10, Math.ceil((words.length * fontSize * scale * 0.55) / NARROWEST));
  return {
    line,
    inset: (line - height) / 2,
    height,
    round: Math.min(6, height / 2),
    wraps,
    between: wraps ? Array.from({ length: Math.max(0, most - 2) }, (_, i) => RAGGED[i % RAGGED.length]) : [],
  };
}

const FILLER = 'some words of the right length for a line that has yet to load, no more than that and never shown to anyone ';
/** Thai is given more room above and below its letters than others (`thaiRoomOver`), so a line of it needs a line of it standing in. */
const THAI_FILLER = 'กำลังโหลดข้อความอยู่ ';

/** Words to stand in for some of about this many characters, in a language's own script where that changes how tall a line is. */
export function ghostWords(length: number, language?: string): string {
  const filler = language === 'th' ? THAI_FILLER : FILLER;
  return filler.repeat(Math.ceil(length / filler.length)).slice(0, length).trimEnd();
}

/** What a sample row or button does when pressed: nothing, since it can't be. */
export const nothing = () => undefined;
