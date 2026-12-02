// The Norwegian tone dictionary (docs/read-and-listen/architecture.md, Speaking, "Norwegian tone
// dictionary"): Språkbanken's NB Uttale (CC0), the word tone of about 645,000 word forms of two
// syllables or more as East Norwegian speaks them, shipped in the app (assets/nb-tones/, written by
// assets/make-nb-tones.py, read by src/ui/norwegianTonesFile.ts). A card's back shows its word's tone
// as a chip, a tapped word in the reader shows it, and the word tone check (wordTone.ts) shows it beside
// the recording's and the take's. Pure, so it's tested.
//
// The file is front-coded (make-nb-tones.py says how), so it's searched as text rather than read into a
// map of every word: only the lines that start over (share nothing with the line before) are indexed,
// and a lookup decodes from the last of those at or before the word.
import type { WordTone } from './wordTone';

/** The credit, shown in Settings, Speaking. CC0 asks for none; it says where the tones come from. */
export const NORWEGIAN_TONES_CREDIT = "Word tones from Språkbanken's NB Uttale (National Library of Norway), CC0.";

export type NorwegianTones = {
  text: string;
  /** Each line that starts over: its word, and where the line starts in `text`. */
  heads: string[];
  starts: number[];
};

/** Whether a speech language (nb-NO, no) is Norwegian, whose words have tones. */
export const isNorwegian = (speechLang: string | undefined): boolean => /^(nb|no)\b/i.test(speechLang ?? '');

/** A tone line's tone code: 1, 2, or 3 for both. */
const TONES: Record<string, WordTone[]> = { '1': [1], '2': [2], '3': [1, 2] };
const SHARED_BASE = 48;

/** The file's text, indexed for `tonesOf`. Comment lines (#) are skipped. */
export function parseNorwegianTones(text: string): NorwegianTones {
  const heads: string[] = [];
  const starts: number[] = [];
  let at = 0;
  while (at < text.length) {
    let end = text.indexOf('\n', at);
    if (end < 0) end = text.length;
    if (text.charCodeAt(at) === SHARED_BASE) {
      heads.push(text.slice(at + 1, end - 1));
      starts.push(at);
    }
    at = end + 1;
  }
  return { text, heads, starts };
}

/** The last index whose head is at or before `word`, or -1. */
function headBefore(heads: readonly string[], word: string): number {
  let lo = 0;
  let hi = heads.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (heads[mid] <= word) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return found;
}

/**
 * A word's tones: [1], [2], or [1, 2] for a word the lexicon gives both (a homograph). Empty when it
 * isn't there: a word of one syllable (always tone 1), a phrase, or one NB Uttale doesn't have.
 */
export function tonesOf(dictionary: NorwegianTones, word: string): WordTone[] {
  const wanted = word.trim().toLowerCase();
  if (!wanted || /\s/.test(wanted)) return [];
  const head = headBefore(dictionary.heads, wanted);
  if (head < 0) return [];
  const { text } = dictionary;
  const stop = head + 1 < dictionary.starts.length ? dictionary.starts[head + 1] : text.length;
  let at = dictionary.starts[head];
  let previous = '';
  while (at < stop) {
    let end = text.indexOf('\n', at);
    if (end < 0) end = text.length;
    const shared = text.charCodeAt(at) - SHARED_BASE;
    const current = previous.slice(0, shared) + text.slice(at + 1, end - 1);
    if (current === wanted) return TONES[text[end - 1]] ?? [];
    if (current > wanted) return [];
    previous = current;
    at = end + 1;
  }
  return [];
}

/** How a word's tones read on a chip: "Tone 2", or "Tone 1 or 2" for both. Empty with none. */
export const toneChip = (tones: readonly WordTone[]): string =>
  tones.length ? `Tone ${[...tones].sort().join(' or ')}` : '';

/** A card side's blocks with the word's tone added to its chips (a chips block of its own when there are none), marked as the chip that opens the tone help. */
export function withToneChip<B extends { role?: string; text: string; chips?: string[]; toneChip?: string }>(blocks: readonly B[], chip: string): B[] {
  if (!chip) return [...blocks];
  const at = blocks.findIndex((b) => b.role === 'chips');
  if (at < 0) return [...blocks, { text: chip, role: 'chips', chips: [chip], toneChip: chip } as B];
  return blocks.map((b, i) => (i === at ? { ...b, text: `${b.text} · ${chip}`, chips: [...(b.chips ?? []), chip], toneChip: chip } : b));
}

/** The superscript figures a tone is written with after a word, as Norwegian dictionaries do: bønner². */
const SUPERSCRIPT: Record<WordTone, string> = { 1: '¹', 2: '²' };

/** How a word's tones are written after it: "²", or "¹/²" for both. Empty with none. */
export const toneMark = (tones: readonly WordTone[]): string => [...tones].sort().map((t) => SUPERSCRIPT[t]).join('/');

/** A card side's blocks with the tone written after the word itself (an emphasized block showing `word`), where there is one. */
export function withToneMark<B extends { text: string; emphasis?: boolean }>(blocks: readonly B[], word: string, mark: string): B[] {
  if (!mark) return [...blocks];
  return blocks.map((b) => (b.emphasis && b.text === word ? { ...b, toneMark: mark } : b));
}
