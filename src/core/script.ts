import { fontCovers, type AppFont } from './fonts';

/** True when `text` contains Thai script, which is hard to read at body size and gets a larger one. */
export const hasThai = (text: string): boolean => /[\u0E00-\u0E7F]/.test(text);

/** True when `text` contains Cyrillic script, whose letters run wide enough that an example sentence takes a smaller size. */
export const hasCyrillic = (text: string): boolean => /[Ѐ-ӿ]/.test(text);

/**
 * The language tag for a word's `roman` line: the language's own (`speech`) when the line is in its
 * script (Japanese's reading in kana), and none when it is a romanization in Latin letters, which
 * VoiceOver should read as English and which takes the app's font rather than the language's.
 */
export const romanLanguage = (roman: string, speech: string | undefined): string | undefined =>
  /[^\p{Script=Latin}\p{M}\p{N}\p{P}\p{S}\s]/u.test(roman) ? speech : undefined;

/** How large Thai text is drawn on a card: one setting for every deck, this phone's own. */
export type ThaiTextSize = 'normal' | 'large' | 'larger' | 'largest';

/** Font sizes in points; `lineHeight` leaves room for Thai's tone marks and vowels above and below the line. */
export const THAI_TEXT_CHOICES: { value: ThaiTextSize; label: string; fontSize: number; lineHeight: number }[] = [
  { value: 'normal', label: 'Normal', fontSize: 17, lineHeight: 26 },
  { value: 'large', label: 'Large', fontSize: 22, lineHeight: 34 },
  { value: 'larger', label: 'Larger', fontSize: 28, lineHeight: 42 },
  { value: 'largest', label: 'Largest', fontSize: 34, lineHeight: 50 },
];

export const DEFAULT_THAI_TEXT_SIZE: ThaiTextSize = 'large';

/**
 * Room around Thai text's lines. Below: lower vowels (ุ ู) and the tails of ฎ/ฏ. React Native on iOS puts a
 * line height's extra space above the text, so the frame's bottom edge still sits at the font's own
 * descent and cuts a lower vowel flat (สูง); padding grows the frame downward instead. Above: a tone mark
 * stacked on an upper vowel (ทั้ง) rises past the font's own ascent and is cut flat by the frame's top edge.
 */
export const thaiVerticalRoom = (fontSize: number): { paddingTop: number; paddingBottom: number } => ({
  paddingTop: Math.round(fontSize * 0.25),
  paddingBottom: Math.round(fontSize * 0.2),
});

export function thaiTextStyle(size: ThaiTextSize): { fontSize: number; lineHeight: number; paddingTop: number; paddingBottom: number } {
  const choice = THAI_TEXT_CHOICES.find((c) => c.value === size) ?? THAI_TEXT_CHOICES[1];
  return { fontSize: choice.fontSize, lineHeight: choice.lineHeight, ...thaiVerticalRoom(choice.fontSize) };
}

/** The line height and padding Thai needs at `fontSize`. */
const thaiRoom = (fontSize: number): { lineHeight: number; paddingTop: number; paddingBottom: number } => ({
  lineHeight: Math.round(fontSize * 1.5),
  ...thaiVerticalRoom(fontSize),
});

/**
 * `base` with a line height tall enough for Thai when `text` has any. A text style that sets only a
 * font size gets the font's default line box, which clips Thai's lower vowels and ฎ/ฏ tails. kit's
 * `Text` does this for what it can see of its own content (`thaiRoomOver`); this is for a style that
 * goes somewhere else (a component that draws the text itself, or text beside the word it's keyed on).
 */
export function withThaiLineHeight<T extends { fontSize: number }>(base: T, text: string): T | (T & { lineHeight: number; paddingTop: number; paddingBottom: number }) {
  return hasThai(text) ? { ...base, ...thaiRoom(base.fontSize) } : base;
}

/** The parts of a flattened text style `thaiRoomOver` reads. Padding may be a percentage, which it leaves alone. */
export interface ThaiRoomStyle {
  fontSize?: number;
  lineHeight?: number;
  padding?: unknown;
  paddingVertical?: unknown;
  paddingTop?: unknown;
  paddingBottom?: unknown;
}

/**
 * What kit's `Text` lays over its flattened style when what it shows has Thai: `withThaiLineHeight`'s
 * line height and padding, each only where the style hasn't already set more (a `thaiTextStyle`, a
 * chip's own padding), so nothing a screen chose is made smaller and a style that already has the room
 * is unchanged. Null for a style with no `fontSize`, which has nothing to size the room from.
 */
export function thaiRoomOver(flat: ThaiRoomStyle): { lineHeight: number; paddingTop?: number; paddingBottom?: number } | null {
  if (typeof flat.fontSize !== 'number') return null;
  const room = thaiRoom(flat.fontSize);
  const side = (own: unknown, needed: number): number | undefined =>
    own === undefined || own === null ? needed : typeof own === 'number' ? Math.max(own, needed) : undefined;
  const top = side(flat.paddingTop ?? flat.paddingVertical ?? flat.padding, room.paddingTop);
  const bottom = side(flat.paddingBottom ?? flat.paddingVertical ?? flat.padding, room.paddingBottom);
  return {
    lineHeight: Math.max(flat.lineHeight ?? 0, room.lineHeight),
    ...(top === undefined ? {} : { paddingTop: top }),
    ...(bottom === undefined ? {} : { paddingBottom: bottom }),
  };
}

/**
 * Whether `node`, a React child tree, shows Thai: its strings (a number never has Thai), arrays, and
 * the children of the elements `opens` says to look into (a fragment, a nested Text). What any other
 * element draws (a component given the word as a prop) isn't seen.
 */
export function showsThai(node: unknown, opens: (type: unknown) => boolean): boolean {
  if (typeof node === 'string') return hasThai(node);
  if (Array.isArray(node)) return node.some((n) => showsThai(n, opens));
  if (typeof node === 'object' && node !== null && 'type' in node && 'props' in node && opens(node.type)) {
    return showsThai((node.props as { children?: unknown } | null)?.children, opens);
  }
  return false;
}

/** A stored setting read back; anything unrecognized is the default. */
export function parseThaiTextSize(raw: string | null | undefined): ThaiTextSize {
  return THAI_TEXT_CHOICES.some((c) => c.value === raw) ? (raw as ThaiTextSize) : DEFAULT_THAI_TEXT_SIZE;
}

/**
 * The system's Japanese face. Kanji drawn in the default face fall back to whichever CJK face the
 * phone's languages pick, often a Chinese one, where 直, 骨 and 今 take their Chinese forms.
 */
export const JAPANESE_FONT = 'Hiragino Sans';

/**
 * Japanese's face for `text`, to spread into a style: when it has kana, or kanji in a Japanese
 * context (`speechLang` ja-*), since kanji alone may be Chinese. Empty otherwise, so the style's own
 * face stays, and empty when `font` (the app's or the card's, AppFont.tsx) is a chosen one that draws
 * Japanese itself (Yomogi, Zen Maru Gothic), which a named face would override.
 */
export function japaneseFont(text: string, speechLang: string | null | undefined, font: AppFont): { fontFamily?: string } {
  if (font !== 'system' && fontCovers(font, ['japanese'])) return {};
  const kana = /[぀-ヿ]/.test(text);
  const kanji = /[㐀-䶿一-鿿]/.test(text);
  return kana || (kanji && !!speechLang?.toLowerCase().startsWith('ja')) ? { fontFamily: JAPANESE_FONT } : {};
}
