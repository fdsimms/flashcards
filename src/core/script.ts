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

/** `base` at the Thai text size setting when `text` has Thai: a lesson's example sentence, a table cell. */
export function atThaiSize<T extends object>(base: T, text: string, size: ThaiTextSize): T | (T & ReturnType<typeof thaiTextStyle>) {
  return hasThai(text) ? { ...base, ...thaiTextStyle(size) } : base;
}

/** `text` cut where Thai starts and stops (spaces inside a Thai phrase stay with it), so Thai in an English sentence can be drawn larger. */
export function thaiParts(text: string): { text: string; thai: boolean }[] {
  return text.split(/([\u0E00-\u0E7F]+(?: +[\u0E00-\u0E7F]+)*)/).map((part, i) => ({ text: part, thai: i % 2 === 1 })).filter((p) => p.text);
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

/**
 * `flat` (a text style) with the font size and line height raised to the largest a nested element in
 * `node` sets for Thai. A line's height comes from the outer `Text`, so a 22 point Thai word inside a
 * 15 point line is cut to the room 15 points needs unless the outer one is sized for the word.
 */
export function sizedForNestedThai(flat: ThaiRoomStyle, node: unknown, opens: (type: unknown) => boolean, flatten: (style: unknown) => ThaiRoomStyle | undefined): ThaiRoomStyle {
  if (Array.isArray(node)) return node.reduce<ThaiRoomStyle>((out, n) => sizedForNestedThai(out, n, opens, flatten), flat);
  if (typeof node !== 'object' || node === null || !('type' in node) || !('props' in node) || !opens(node.type)) return flat;
  const props = node.props as { children?: unknown; style?: unknown } | null;
  const own = showsThai(props?.children, opens) ? flatten(props?.style) : undefined;
  const larger = (a: number | undefined, b: number | undefined) => (a === undefined || b === undefined ? a ?? b : Math.max(a, b));
  const out = own ? { ...flat, fontSize: larger(flat.fontSize, own.fontSize), lineHeight: larger(flat.lineHeight, own.lineHeight) } : flat;
  return sizedForNestedThai(out, props?.children, opens, flatten);
}

/** Whether `language` (a speech tag, th-TH, or a bare th) is Thai. */
export const isThaiLanguage = (language: string | null | undefined): boolean => language?.split(/[-_]/)[0]?.toLowerCase() === 'th';

/**
 * Whether a text field needs Thai's room. A field for Thai (`language`, the keyboard it asks for)
 * always does, so the room is there before the first letter and the box doesn't grow as the learner
 * starts typing. Any other field does when its text has Thai, or its placeholder while it's empty.
 */
export function inputShowsThai({ language, value, defaultValue, placeholder }: { language?: string | null; value?: string; defaultValue?: string; placeholder?: string }): boolean {
  if (isThaiLanguage(language)) return true;
  return hasThai((value ?? defaultValue) || (placeholder ?? ''));
}

/** The parts of a flattened text field style `thaiInputRoomOver` reads. */
export interface ThaiInputStyle extends ThaiRoomStyle {
  minHeight?: unknown;
}

/**
 * What kit's `TextInput` lays over its flattened style when it needs Thai's room, never making
 * smaller what the style already set. A `multiline` field (a UITextView) takes `thaiRoomOver`'s line
 * height and padding, as a `Text` does.
 *
 * A single-line field (a UITextField) takes neither. React Native's iOS TextInput sets a line height
 * as the paragraph's minimum and maximum line height with no baseline offset (RCTAttributedTextUtils.mm;
 * TextInput never calls `RCTApplyBaselineOffset`, which centres a `Text`'s lines), so in a
 * UITextField the extra height lands above the glyphs and the typed text, placeholder and caret
 * sit off centre. The fix for the old architecture (facebook/react-native#37465, #38359) went with
 * it, and the new architecture's (commit acf8672, "center TextInput text, placeholder, and caret
 * when lineHeight > fontSize") isn't in 0.88.1, the version here. Padding is
 * no better: it insets the editing rect the text is laid out in, so where the style's `minHeight`
 * already sets the box's height, more padding leaves the glyphs less room, not more. A taller
 * `minHeight` grows the box itself, and UITextField centres its line in it: the room is split
 * evenly, so the line gets twice the larger side's room, on top of the style's own padding. Null
 * where it can't be worked out (no `fontSize`, a padding or `minHeight` in percent).
 */
export function thaiInputRoomOver(flat: ThaiInputStyle, multiline: boolean): { lineHeight: number; paddingTop?: number; paddingBottom?: number } | { minHeight: number } | null {
  if (multiline) return thaiRoomOver(flat);
  if (typeof flat.fontSize !== 'number') return null;
  const points = (v: unknown): number | undefined => (v === undefined || v === null ? 0 : typeof v === 'number' ? v : undefined);
  const top = points(flat.paddingTop ?? flat.paddingVertical ?? flat.padding);
  const bottom = points(flat.paddingBottom ?? flat.paddingVertical ?? flat.padding);
  const min = points(flat.minHeight);
  if (top === undefined || bottom === undefined || min === undefined) return null;
  const room = thaiVerticalRoom(flat.fontSize);
  // The font's own line box when the style sets none (iOS's system font is about 1.2 times its size).
  const line = Math.max(flat.lineHeight ?? 0, Math.ceil(flat.fontSize * 1.2));
  return { minHeight: Math.max(min, top + bottom + line + 2 * Math.max(room.paddingTop, room.paddingBottom)) };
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
