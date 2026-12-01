// The Japanese accent dictionary (docs/read-and-listen/architecture.md, Speaking, "Accent dictionary"):
// Kanjium's list of about 124,000 words with their Tokyo pitch accent (CC BY-SA 4.0), downloaded to the
// phone once from jsDelivr at a fixed commit (src/ui/accentDictionaryFile.ts), as the Japanese fonts
// are. A card's reading shows its accent, a tapped word in the reader shows it, and the pitch accent
// check (pitchAccent.ts) shows it beside the recording's and the take's. Pure, so it's tested.
import { morae } from './pitchAccent';

/** The file: Kanjium's accents.txt at a fixed commit, and its exact size (a download of any other size is thrown away). */
export const ACCENT_DICTIONARY = {
  url: 'https://cdn.jsdelivr.net/gh/mifunetoshiro/kanjium@8a0cdaa16d64a281a2048de2eee2ec5e3a440fa6/data/source_files/raw/accents.txt',
  bytes: 3_226_405,
  /** Where it's kept in the documents folder; bump it to download again. */
  dir: 'accent-dictionary-1',
  name: 'accents.txt',
};

/** The credit Kanjium's license asks for, shown where the dictionary is downloaded. */
export const ACCENT_CREDIT = 'Pitch accent data from the Kanjium project, CC BY-SA 4.0.';

/** A word's readings, each with its accents: Kanjium's numbers, 0 for none inside the word, n for a drop after the nth mora. */
export type AccentEntry = { reading: string; accents: number[] };
export type AccentDictionary = ReadonlyMap<string, AccentEntry[]>;

const toHiragana = (s: string): string => s.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));

/** Kanjium's accents.txt (word, reading, accents comma-separated, a line each) read into a dictionary by word. Lines that don't read are skipped. */
export function parseAccents(text: string): AccentDictionary {
  const out = new Map<string, AccentEntry[]>();
  for (const line of text.split('\n')) {
    const [word, reading, numbers] = line.replace(/\r$/, '').split('\t');
    if (!word || !reading || !numbers) continue;
    const accents = numbers.split(',').map((n) => Number(n.trim())).filter((n) => Number.isInteger(n) && n >= 0);
    if (!accents.length) continue;
    const list = out.get(word);
    if (list) list.push({ reading, accents });
    else out.set(word, [{ reading, accents }]);
  }
  return out;
}

/**
 * The accents of a word read a certain way (a card's Entry and KanaReading, a tapped word and its kana):
 * the entry for that reading, or when no reading is given, the word's only one. Empty when the
 * dictionary doesn't have it, or can't tell which of its readings is meant.
 */
export function accentsOf(dictionary: AccentDictionary, word: string, reading: string): number[] {
  const entries = dictionary.get(word.trim());
  if (!entries?.length) return [];
  const wanted = toHiragana(reading.trim());
  if (wanted) return entries.find((e) => toHiragana(e.reading) === wanted)?.accents ?? [];
  const readings = new Set(entries.map((e) => toHiragana(e.reading)));
  return readings.size === 1 ? entries[0].accents : [];
}

/**
 * Where an accent puts the drop, as pitchAccent.ts counts it: the index of the last high mora, or null
 * for none in the word (flat, 0). A drop after the last mora (odaka) is that last index: inside the
 * word it sounds flat, and the drop is on the particle after it.
 */
export function dropOfAccent(accent: number, count: number): number | null {
  return accent === 0 || accent > count ? null : accent - 1;
}

/** A reading written with its accent: ꜜ after the mora before the drop (はしꜜ for a drop on the particle after it), "flat" for none. */
export function markedReading(reading: string, accent: number): string {
  const split = morae(reading);
  if (!split.length) return reading;
  if (accent === 0 || accent > split.length) return `${reading} (flat)`;
  return [...split.slice(0, accent), 'ꜜ', ...split.slice(accent)].join('');
}

/** Every accent of a reading, written out: "たまꜜご or たまご (flat)". Empty with none. */
export function readingWithAccents(reading: string, accents: readonly number[]): string {
  return [...new Set(accents)].map((a) => markedReading(reading, a)).join(' or ');
}

/**
 * How an accent is drawn over a reading's morae: which are high, and the mora after which the pitch drops
 * (null for none inside the word). The first mora is low unless the accent is on it (1); the morae from the
 * second up to the accent are high, every one to the end for a flat word (0), whose first mora is still low.
 */
export function pitchShape(count: number, accent: number): { high: boolean[]; dropAfter: number | null } {
  const drop = dropOfAccent(accent, count);
  const high = Array.from({ length: count }, (_, i) => (accent === 1 ? i === 0 : i > 0 && (drop === null || i <= drop)));
  return { high, dropAfter: drop };
}

/**
 * A card side's blocks with the reading (the KanaReading block) written with its accents, where there are
 * any: its text as `readingWithAccents` writes it (what VoiceOver and a search read), and `pitch`, which the
 * screen draws as a line over the high morae with a tick down where the pitch drops.
 */
export function withAccentOnReading<B extends { role?: string; text: string }>(blocks: readonly B[], reading: string, accents: readonly number[]): B[] {
  const marked = readingWithAccents(reading, accents);
  if (!marked) return [...blocks];
  const pitch = { reading, accents: [...new Set(accents)] };
  return blocks.map((b) => (b.role === 'reading' ? { ...b, text: marked, pitch } : b));
}
