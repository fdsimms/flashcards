/**
 * How large a card's word is drawn on the card table: as large as fits on one line, up to `HEADWORD_MOST`, and
 * never smaller than the size every card's word has elsewhere, so a phrase or a sentence looks as it always did.
 */

export const HEADWORD_MOST = 60;

/** Thai vowels and tone marks drawn over or under a letter, and combining accents, which take no width of their own. */
const NO_WIDTH = /[\u0300-\u036f\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/;
const FULL_WIDTH = /[\u1100-\u11ff\u3000-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/;
const WIDE = /[mwMW@%\u0416\u0428\u0429\u042b\u042e\u0436\u0448\u0449\u044b\u044e\u041c\u043c\u0444\u0424]/;
const NARROW = /[iljtfrI.,'’·()\-¹²³⁰-⁹ ]/;

/** A line's width in semibold type, as a share of its font size. It errs wide, since a word that breaks in the middle is worse than one a little smaller. */
export function widthInEms(text: string): number {
  let ems = 0;
  for (const ch of text.normalize('NFC')) {
    ems += NO_WIDTH.test(ch) ? 0 : FULL_WIDTH.test(ch) ? 1.05 : WIDE.test(ch) ? 0.95 : NARROW.test(ch) ? 0.42 : /\p{Lu}/u.test(ch) ? 0.76 : 0.65;
  }
  return ems;
}

/**
 * `room` is the line's width in points, `grow` what the size is multiplied by once drawn (the card's Text size times iOS's own), `least` the size elsewhere.
 * `most` is for a card that draws its word larger still (a WaniKani item's characters, `cardFit.ts`).
 */
export function headwordSize(text: string, room: number, grow: number, least: number, most = HEADWORD_MOST): number {
  const ems = widthInEms(text);
  if (!ems || text.includes('\n')) return least;
  return Math.max(least, Math.min(most, Math.floor(room / (ems * grow))));
}

/**
 * Whether the word is held to one line, shrunk by iOS where it draws wider than the estimate (a wider card font).
 * A phrase or a sentence too long for a line at `least` wraps as it always did, and so does a text with no spaces
 * that's far too long for one, which would otherwise be drawn tiny.
 */
export function keptOnOneLine(text: string, room: number, grow: number, least: number): boolean {
  const width = widthInEms(text) * grow * least;
  if (!width || text.includes('\n')) return false;
  return width <= room || (!/\s/.test(text.trim()) && width * ONE_WORD_SCALE <= room);
}

/** How far under `least` a single long word is shrunk to stay whole. */
const ONE_WORD_SCALE = 0.7;

/** iOS's lowest scale for a word held to one line: enough for `HEADWORD_MOST` to come down well past its estimate. */
export const ONE_LINE_MIN_SCALE = 0.4;
