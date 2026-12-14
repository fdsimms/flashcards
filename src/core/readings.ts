import { htmlToText } from './html';

/**
 * A Japanese note's KanaReading, which holds more than one reading when a word is read differently
 * for different meanings (辛い: つらい for "painful", からい for "spicy"). One reading per line
 * (`<br>`), each followed by the numbers of the Meaning's senses it belongs to in brackets:
 *
 *   つらい (1)
 *   からい (2, 3)
 *
 * A note with one reading has no brackets and works as it always did. A reading may still list
 * alternatives joined by 、 (the first is the one the card is read as), as WaniKani's notes do.
 * This is the one place that reads the field: anything that wants "the" reading asks `firstReading`,
 * so a bracket or a second line is never taken for kana.
 */

export interface Reading {
  /** The reading as written, alternatives included, without its bracket. */
  reading: string;
  /** The senses (from 1) it belongs to; empty when the line names none. */
  senses: number[];
}

const SENSES = /\s*[(（]\s*(\d+(?:\s*[,、]\s*\d+)*)\s*[)）]\s*$/;

/** The readings in a KanaReading field (HTML or plain text), in order. */
export function readingsOf(field: string | undefined): Reading[] {
  const out: Reading[] = [];
  for (const raw of htmlToText(field ?? '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const m = SENSES.exec(line);
    const reading = (m ? line.slice(0, m.index) : line).trim();
    if (reading) out.push({ reading, senses: m ? m[1].split(/[,、]/).map((n) => Number(n.trim())) : [] });
  }
  return out;
}

/** The reading a card shows and speaks: the first line's reading, alternatives and all, or '' for none. */
export function cardReading(field: string | undefined): string {
  return readingsOf(field)[0]?.reading ?? '';
}

/** The reading a card is read as: the first alternative of the first line, or '' for none. */
export function firstReading(field: string | undefined): string {
  const first = readingsOf(field)[0]?.reading ?? '';
  return first.split(/[、,，]/)[0]?.trim() ?? '';
}

/** Every reading and alternative in the field, without brackets (what a typed answer may be). */
export function allReadings(field: string | undefined): string[] {
  return [...new Set(readingsOf(field).flatMap((r) => r.reading.split(/[、,，/;]/).map((p) => p.trim()).filter(Boolean)))];
}

/**
 * The reading each of a numbered Meaning's `senseCount` senses takes (index 0 is sense 1), or null
 * unless the field gives two or more readings that between them cover every sense exactly once:
 * data that doesn't is shown as a single reading rather than guessed at.
 */
export function readingPerSense(field: string | undefined, senseCount: number): string[] | null {
  const readings = readingsOf(field);
  if (readings.length < 2 || senseCount < 2) return null;
  const per: (string | undefined)[] = Array.from({ length: senseCount }, () => undefined);
  for (const r of readings) {
    if (!r.senses.length) return null;
    for (const n of r.senses) {
      if (!Number.isInteger(n) || n < 1 || n > senseCount || per[n - 1] !== undefined) return null;
      per[n - 1] = r.reading;
    }
  }
  return per.every((p) => p !== undefined) ? (per as string[]) : null;
}

/** How many readings a card's front says the answer has, or null for one. */
export function readingCountLabel(count: number): string | null {
  return count >= 2 ? `${count} readings` : null;
}

/** How many readings the answer groups by sense (0 when `readingPerSense` finds none). */
export function groupedReadingCount(field: string | undefined, senseCount: number): number {
  const per = readingPerSense(field, senseCount);
  return per ? new Set(per).size : 0;
}
