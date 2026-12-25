// The typeface the reader draws a text in. Pure, so it's tested; Reader.tsx spreads the result into a Text style.
import { fontCovers, resolveFontFace, type AppFont } from '../core/fonts';
import { JAPANESE_FONT } from '../core/script';
import type { GlossLanguage } from './api';

/** Thai comes in looped letters (the system face) and loopless ones (Prompt, bundled in app.json). */
export type ThaiFont = 'looped' | 'loopless';

export const THAI_FONTS: ThaiFont[] = ['looped', 'loopless'];

/** How much bigger or smaller than a language's own reading size the reader draws a text. */
export type TextSize = 'small' | 'default' | 'large' | 'larger' | 'largest';

export const TEXT_SIZES: TextSize[] = ['small', 'default', 'large', 'larger', 'largest'];

export const TEXT_SIZE_LABELS: Record<TextSize, string> = { small: 'Small', default: 'Default', large: 'Large', larger: 'Larger', largest: 'Largest' };

const TEXT_SIZE_SCALE: Record<TextSize, number> = { small: 0.85, default: 1, large: 1.2, larger: 1.45, largest: 1.75 };

/** The multiplier a text size stands for, over a screen's own sizes. */
export function textScale(size: TextSize): number {
  return TEXT_SIZE_SCALE[size];
}

/** A language's base font size at the chosen text size, to the half point. */
export function scaledFontSize(base: number, size: TextSize): number {
  return Math.round(base * TEXT_SIZE_SCALE[size] * 2) / 2;
}

/**
 * A language's text for a talking point, at the reader's text size: `share` of its reading size
 * (Thai sits bigger than Latin text at the same size) with the line height that language needs.
 */
export function talkTextStyle(info: { fontSize: number; lineHeight: number }, size: TextSize, share = 0.85): { fontSize: number; lineHeight: number } {
  const fontSize = scaledFontSize(info.fontSize * share, size);
  return { fontSize, lineHeight: Math.round(fontSize * info.lineHeight) };
}

export type ReadFont = {
  /** Unset means the system face. */
  fontFamily?: string;
  /** Used for a practice word. */
  emphasis: { fontFamily?: string; fontWeight: '700' | 'normal' };
  /** Semibold text (a line's heading, a chosen answer): the face to spread in place of `fontWeight: '600'`. */
  strong: { fontFamily?: string; fontWeight: '600' | 'normal' };
  /** Thai in the system face: the share of the line's size a word with no Thai in it (a number, English) is drawn at. See `wordFontSize`. */
  latinScale?: number;
  /** Thai: a space beside a number is drawn narrower (`spaceWidth`), since captions put one on each side of every number. */
  tightNumbers?: boolean;
};

/**
 * Thai is drawn bigger than Latin text at the same size, because Thai's glyphs are small. The system
 * face's digits and letters are not, so "2551" in a Thai line stood a third taller than the Thai beside
 * it. Prompt draws its own Latin at a matching size, so only the system face needs this. 0.8 left a
 * number looking small and loose beside the Thai, so it's 0.9 (the owner's pick from a mock).
 */
const THAI_SYSTEM_LATIN_SCALE = 0.9;

/**
 * Where a drawn word's baseline sits below the top of its line box, per point of font size, is
 * (ascender - descender) / 2 of the system face, because React Native centers a font's line in the
 * `lineHeight`. A word drawn smaller therefore rides higher than the Thai beside it, by this much per
 * point of difference. SF's ascender (0.952) and descender (0.238) are from memory, not read from the
 * font on a device: check a number against the Thai beside it before trusting it.
 */
const SYSTEM_BASELINE_PER_POINT = (0.952 - 0.238) / 2;

/** A space is this share of the font size wide, and a narrow one this share: beside a number in Thai, and before ! ? and ; in French. */
const SPACE_WIDTH = 0.3;
const NARROW_SPACE_WIDTH = 0.15;
const NARROW_SPACE = '\u202f';

const THAI_CHARACTER = /[\u0E00-\u0E7F]/;
const LATIN_OR_DIGIT = /[A-Za-z0-9]/;

/** The size to draw one word at: the line's size, or the face's `latinScale` of it for a word with no Thai and some Latin or digits. */
export function wordFontSize(font: ReadFont, fontSize: number, text: string): number {
  if (!font.latinScale || THAI_CHARACTER.test(text) || !LATIN_OR_DIGIT.test(text)) return fontSize;
  return Math.round(fontSize * font.latinScale * 2) / 2;
}

/** How far down to draw a word so its baseline matches the line's: a smaller word (`wordFontSize`) otherwise sits high. 0 for a word at the line's size. */
export function wordBaselineShift(font: ReadFont, fontSize: number, text: string): number {
  return Math.round((fontSize - wordFontSize(font, fontSize, text)) * SYSTEM_BASELINE_PER_POINT * 4) / 4;
}

/** The width of `space` in a line at `fontSize`; narrower for a narrow one, and beside a number in Thai (`besideNumber`, wordLayout.ts). */
export function spaceWidth(font: ReadFont, fontSize: number, besideNumber: boolean, space: string): number {
  return fontSize * ((font.tightNumbers && besideNumber) || space === NARROW_SPACE ? NARROW_SPACE_WIDTH : SPACE_WIDTH);
}

// A bundled family is registered by its PostScript names, so iOS finds a weight by name: asking a custom
// family for weight 700 draws a synthesized bold, which `resolveFontFace` avoids by picking the face itself.
// Prompt has no bold, so a practice word uses its Medium face.
const EMPHASIS_FACE: Partial<Record<AppFont, string>> = { prompt: 'Prompt-Medium' };

/**
 * The faces Read & Listen draws a text of `language` in, for the font chosen for that language (else the
 * app's: `useLanguageFont`). Japanese keeps its own face unless the chosen font draws Japanese itself, so
 * kanji keep their Japanese forms (script.ts); it has real bold weights.
 */
export function readFont(language: GlossLanguage, font: AppFont = 'system'): ReadFont {
  if (language === 'ja' && (font === 'system' || !fontCovers(font, ['japanese']))) {
    return { fontFamily: JAPANESE_FONT, emphasis: { fontFamily: JAPANESE_FONT, fontWeight: '700' }, strong: { fontFamily: JAPANESE_FONT, fontWeight: '600' } };
  }
  const regular = resolveFontFace(font, 400);
  // `fontFamily: undefined` is a choice (the system face), which the app's font leaves alone; leaving the key out would let it in.
  if (!regular) {
    const system: ReadFont = { emphasis: { fontWeight: '700' }, strong: { fontFamily: undefined, fontWeight: '600' } };
    return language === 'th' ? { ...system, latinScale: THAI_SYSTEM_LATIN_SCALE, tightNumbers: true } : system;
  }
  return {
    fontFamily: regular,
    emphasis: { fontFamily: EMPHASIS_FACE[font] ?? resolveFontFace(font, 700), fontWeight: 'normal' },
    strong: { fontFamily: resolveFontFace(font, 600), fontWeight: 'normal' },
    ...(language === 'th' ? { tightNumbers: true } : null),
  };
}

/**
 * The font a language's text was in before fonts were chosen per language: Thai's Looped or Loopless
 * setting, which is now a Thai font (System or Prompt). Used only for a language with no choice made yet.
 */
export function legacyLanguageFont(language: GlossLanguage, thaiFont: ThaiFont): AppFont | undefined {
  return language === 'th' && thaiFont === 'loopless' ? 'prompt' : undefined;
}
