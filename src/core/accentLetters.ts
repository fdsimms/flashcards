/**
 * Typing a language's marked letters without holding down a key: which ones the bar over the keyboard
 * has (src/ui/AccentBar.tsx), what tapping one does to the text, and which letters of an answer can
 * have their mark changed by a tap (src/ui/MarkTiles.tsx).
 */
import { unaccented } from './letters';

/**
 * The letters the bar shows for a language, in the order it shows them, always all of them: a set that
 * changed with the question would give the answer away. Besides marked letters it has the ones iOS puts
 * under another key (ß, œ, ъ). A language with none here has no bar.
 */
const LETTERS: Record<string, string> = {
  es: 'áéíóúüñ',
  fr: 'éèêëàâçùûüôœîï',
  de: 'äöüß',
  pl: 'ąćęłńóśźż',
  nb: 'æøåé',
  el: 'άέήίόύώϊϋΐ',
  ru: 'ёъ',
};

/**
 * Letters a language's own keyboard has a key for, left off the bar while that keyboard is enabled.
 * Only Spanish: whether German's ä, ö and ü have keys depends on the layout (a keyboard for two
 * languages hides them under a, o and u), which iOS doesn't tell an app, and one key too many is
 * better than a letter missing from the bar.
 */
const HAS_KEY: Record<string, string> = { es: 'ñ' };

/** Marked letters every keyboard for the language has, so not on the bar, but still a mark an answer can get wrong. */
const ON_EVERY_KEYBOARD: Record<string, string> = { ru: 'й' };

const code = (tag: string | undefined | null): string => tag?.split(/[-_]/)[0]?.toLowerCase() ?? '';

/** The bar's letters for a speech tag or a language code. `ownKeyboard`: whether the language's own keyboard is enabled (false when it's typed on the English one). */
export function barLetters(tag: string | undefined | null, ownKeyboard: boolean): string[] {
  const language = code(tag);
  const skip = ownKeyboard ? HAS_KEY[language] ?? '' : '';
  return Array.from(LETTERS[language] ?? '').filter((l) => !skip.includes(l));
}

const lower = (s: string) => s.toLocaleLowerCase();
/** The letter without its mark, small: É is e. */
const plain = (letter: string): string => unaccented(lower(letter));
const isCapital = (letter: string) => letter !== lower(letter);

export interface Placed {
  text: string;
  caret: number;
  /** The plain letter this one took the place of. Handed to the next tap, which puts it back (`placeLetter`). */
  over?: string;
}

/**
 * What the text is after `letter` is tapped on the bar. It goes in at the caret, or in place of what's
 * selected, except right after the same letter without its mark, or with another one, which it replaces:
 * atajar's e is typed before the accent is thought of, and there's nothing to delete. So creé, typed
 * c r e é, comes out as cré; the same letter tapped again (`over`, from the last tap) makes it creé.
 * A capital stays one.
 */
export function placeLetter(text: string, selection: { start: number; end: number }, letter: string, over?: string): Placed {
  const start = Math.max(0, Math.min(selection.start, text.length));
  const end = Math.max(start, Math.min(selection.end, text.length));
  const before = text.slice(0, start);
  const after = text.slice(end);
  const prev = start === end ? before.slice(-1) : '';
  if (prev && lower(prev) === letter) {
    return over ? { text: before.slice(0, -1) + over + letter + after, caret: start + 1 } : { text: before + letter + after, caret: start + letter.length };
  }
  if (prev && plain(prev) === plain(letter)) {
    const put = isCapital(prev) ? letter.toLocaleUpperCase() : letter;
    return { text: before.slice(0, -1) + put + after, caret: start, ...(lower(prev) === plain(prev) ? { over: prev } : {}) };
  }
  return { text: before + letter + after, caret: start + letter.length };
}

/** Where iOS leaves the caret when the app sets a field's text: as far from the end as it was. */
export const caretAfter = (was: string, now: string, caret: number): number => Math.max(0, Math.min(now.length, now.length - (was.length - caret)));

/**
 * The ways a letter of an answer can be marked, plain first (e, é, è...), or none when it takes no mark
 * in the language. Every letter that could have one is offered, not the one that's wrong, which would
 * be telling. A letter a mark can't be the only difference in (ß, œ) has none.
 */
export function markChoices(letter: string, tag: string | undefined | null): string[] {
  const language = code(tag);
  const base = plain(letter);
  if (base.length !== 1) return [];
  const marked = Array.from((LETTERS[language] ?? '') + (ON_EVERY_KEYBOARD[language] ?? '')).filter((l) => l !== base && plain(l) === base);
  if (!marked.length) return [];
  const all = [base, ...marked, ...(lower(letter) === base || marked.includes(lower(letter)) ? [] : [lower(letter)])];
  return isCapital(letter) ? all.map((l) => l.toLocaleUpperCase()) : all;
}

/** The answer's letters, each with whether a tap can change its mark. */
export function markTiles(text: string, tag: string | undefined | null): { letter: string; takesMark: boolean }[] {
  return Array.from(text.normalize('NFC'), (letter) => ({ letter, takesMark: markChoices(letter, tag).length > 0 }));
}

/**
 * Whether a held answer's box is still drawn as its letters. `held` is the text the letters were last drawn for,
 * null once the answer was typed in (the box is a plain one from then on), undefined while there's nothing to hold.
 * `text` is what the box holds now, undefined while there's nothing to hold.
 */
export function followTiles(held: string | null | undefined, text: string | undefined): string | null | undefined {
  if (text === undefined) return undefined;
  if (held === undefined) return text;
  return held === text ? held : null;
}

/** The text with the letter at `index` (of `markTiles`) given its next mark, going around. */
export function nextMark(text: string, index: number, tag: string | undefined | null): string {
  const letters = Array.from(text.normalize('NFC'));
  const choices = markChoices(letters[index] ?? '', tag);
  if (!choices.length) return text;
  letters[index] = choices[(choices.indexOf(letters[index]) + 1) % choices.length];
  return letters.join('');
}
