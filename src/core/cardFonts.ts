// A card page's font: the `@font-face` rules and the rule that sets it. Pure, so it's tested; the files
// themselves are copied where the page can read them by src/media/cardFonts.ts.
import { LATIN_RANGE, NOT_LATIN_RANGE } from './englishRuns';
import { FONT_WEIGHTS, fontFileName, fontOption, type AppFont } from './fonts';

/** Where the font files go in the documents folder, which card pages can read. Bump it to replace the files. */
export const CARD_FONTS_DIR = 'card-fonts-2';

const MARKER = /\/\*card-font:(\w+)\*\//g;

/** The family name a page's rules use, so a deck's own `font-family: Nunito` can't pick up ours by accident. */
const cssFamily = (id: AppFont) => `Franki ${fontOption(id).label}`;

/** The `@font-face` rules of one family under the name `family`, limited to `range` when given. */
function faceRules(id: AppFont, base: string, family: string, range?: string): string[] {
  return FONT_WEIGHTS.map((w) => ({ w, file: fontFileName(id, w) }))
    .filter((f): f is { w: typeof f.w; file: string } => !!f.file)
    .map((f) => `@font-face { font-family: "${family}"; font-weight: ${f.w}; src: url("${base}${f.file}");${range ? ` unicode-range: ${range};` : ''} }`);
}

/** A font and the folder its files are in, as a URI with a trailing slash. */
export interface PageFont {
  id: AppFont;
  base: string;
}

/**
 * The CSS that sets a card page in `font`, with its English in `english` when that's given, or nothing
 * when there's nothing to set (the system font: a deck's own styling then stands). It goes after the
 * deck's CSS, on `body.card`, which outranks a deck's plain `.card { font-family: arial }` (most imported
 * decks have one) but not a font a deck sets on its own field's class. The system font stays in the list,
 * so a script the family doesn't cover (Thai, Japanese) falls to it as it does on a screen. With
 * `english`, `unicode-range` keeps each family to its own letters, so a system English needs no family.
 */
export function cardFontCss(font: PageFont | undefined, english?: PageFont): string {
  const split = !!english && english.id !== (font?.id ?? 'system');
  const sides = [
    ...(split ? [{ font: english!, family: `Franki English ${fontOption(english!.id).label}`, range: LATIN_RANGE }] : []),
    ...(font ? [{ font, family: cssFamily(font.id), range: split ? NOT_LATIN_RANGE : undefined }] : []),
  ].map((s) => ({ ...s, rules: faceRules(s.font.id, s.font.base, s.family, s.range) })).filter((s) => s.rules.length > 0);
  if (sides.length === 0) return '';
  const families = sides.map((s) => `"${s.family}", `).join('');
  return `${sides.map((s) => `/*card-font:${s.font.id}*/`).join('')}\n${sides.flatMap((s) => s.rules).join('\n')}\nbody.card { font-family: ${families}-apple-system, system-ui, sans-serif; }`;
}

/** The fonts a card page was built with, read back so the files can be put in place before it loads. */
export function pageFonts(html: string): AppFont[] {
  return [...new Set([...html.matchAll(MARKER)].map((m) => m[1] as AppFont).filter((id) => fontOption(id).id === id))];
}
