// Read a photo (docs/read-and-listen/architecture.md, "Read a photo"): the text in a photo of a menu,
// a sign or a page, read on the phone by Apple's Vision (modules/text-recognition) where it can read
// the language, else by Claude on the owner's server once they've turned that on, then shown with
// every word tappable, and kept as one of Your texts only if they choose. Pure, so it's tested; the
// screen is src/ui/reader/ReadPhoto.tsx. Nothing here is a rating.
import type { GlossLanguage } from './api';

/** A piece of text Vision found, with its box: top-left origin, 0 to 1 across the upright photo. */
export type TextBox = { text: string; x: number; y: number; w: number; h: number };

/** About what Claude costs to read a photo (Sonnet: an image of about 1,600 tokens and the lines it writes back). */
export const PHOTO_READ_USD = 0.01;

/** The most of a photo's text glossed at once: a menu or a page. */
export const MAX_PHOTO_CHARS = 4000;

/**
 * The photo's lines in reading order: pieces whose middles sit at the same height make one line, read
 * left to right, and the lines run top to bottom.
 */
export function readingOrder(boxes: readonly TextBox[]): string[] {
  const rows: { top: number; bottom: number; boxes: TextBox[] }[] = [];
  for (const box of [...boxes].filter((b) => b.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const middle = box.y + box.h / 2;
    const row = rows.find((r) => middle >= r.top && middle <= r.bottom);
    if (row) {
      row.boxes.push(box);
      row.top = Math.min(row.top, box.y);
      row.bottom = Math.max(row.bottom, box.y + box.h);
    } else {
      rows.push({ top: box.y, bottom: box.y + box.h, boxes: [box] });
    }
  }
  return rows
    .sort((a, b) => a.top - b.top)
    .map((r) => r.boxes.sort((a, b) => a.x - b.x).map((b) => b.text.trim()).join(' '));
}

// What Vision calls a language, where it isn't the language's own code first.
const VISION_NAMES: Partial<Record<GlossLanguage, readonly string[]>> = {
  nb: ['nb', 'no', 'nn'],
  // Toki Pona is written in plain Latin letters, which English's model reads.
  tok: ['en'],
};

/** Vision's name for the language on this iPhone ("th-TH"), or null when it can't read it in a photo. */
export function visionLanguage(language: GlossLanguage, supported: readonly string[]): string | null {
  const codes = VISION_NAMES[language] ?? [language];
  for (const code of codes) {
    const found = supported.find((s) => s.split('-')[0].toLowerCase() === code);
    if (found) return found;
  }
  return null;
}

/** The photo's text, as edited, in lines to gloss: none empty, each on its own. */
export function photoLines(text: string): string[] {
  return text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/** Where a word from the photo was met, for its note's Source: the name given to it, else "A photo". */
export function photoWhere(title: string): string {
  return title.trim() || 'A photo';
}
