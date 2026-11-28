// The word tone check under Record yourself's pitch line (docs/read-and-listen/architecture.md, Speaking,
// "Word tone check"): for a Norwegian word of two syllables or more, which of the two word tones the
// card's recording has and which the take has. In East Norwegian (Oslo's, and the Azure voices'), tone 1
// starts low on the stressed syllable and rises; tone 2 starts high there and falls before it rises
// (bønder, farmers, against bønner, beans). Like the Thai tone check (toneCheck.ts) it compares the take
// with the recording, and it's a guide, never a score or a rating: nothing here reaches a card. Pure, so
// it's tested.
import { htmlToText } from './html';
import type { PitchLine } from './pitch';
import type { Note } from './types';

export type WordTone = 1 | 2;

/** Fewer voiced points than this (120 ms) is too little to tell the two apart. */
const MIN_POINTS = 12;
/** A fall of at least this many semitones from an early high to the dip after it is tone 2's. */
const FALL = 2;
/** Tone 2 starts this far above the dip; tone 1 starts within this of the lowest point. */
const START = 1.5;
/** Tone 1 rises at least this far from its start. */
const RISE = 1;

const VOWELS = /[aeiouyæøå]+/gi;

/** How many syllables a Norwegian word has, by its groups of vowels; null for a phrase (more than one word). */
export function norwegianSyllables(word: string): number | null {
  const text = word.trim();
  if (!text || /\s/.test(text)) return null;
  return text.match(VOWELS)?.length ?? 0;
}

/** Whether a Norwegian note's word gets the check: one word of two syllables or more (one syllable is always tone 1). */
export function hasWordTone(note: Pick<Note, 'fields'>): boolean {
  return (norwegianSyllables(htmlToText(note.fields.Entry ?? '')) ?? 0) >= 2;
}

/** The word tone a pitch line has, or undefined when too little was heard, or its shape is neither. */
export function wordToneOf(line: PitchLine): WordTone | undefined {
  const points = line.points.filter((p): p is { t: number; semitones: number } => p !== null);
  if (points.length < MIN_POINTS) return undefined;
  const values = points.map((p) => p.semitones);
  const lowest = Math.min(...values);
  const head = Math.max(2, Math.floor(points.length / 10));
  const start = values.slice(0, head).reduce((a, b) => a + b, 0) / head;
  // The early high: the highest point in the first third.
  const early = points.filter((p) => p.t <= 0.33);
  const peak = early.reduce((a, b) => (b.semitones > a.semitones ? b : a), early[0] ?? points[0]);
  // The dip after it, before the last quarter.
  const after = points.filter((p) => p.t > peak.t && p.t <= 0.75);
  const dip = after.length ? Math.min(...after.map((p) => p.semitones)) : peak.semitones;
  if (peak.semitones - dip >= FALL && start - dip >= START) return 2;
  const latest = Math.max(...points.filter((p) => p.t >= 0.5).map((p) => p.semitones));
  if (start - lowest <= START && latest - start >= RISE) return 1;
  return undefined;
}

export type WordToneCheck = {
  recording: WordTone | undefined;
  yours: WordTone | undefined;
  verdict: 'same' | 'different' | 'unclear';
};

/** The recording's word tone and the take's, and whether they're the same. */
export function wordToneCheck(recording: PitchLine, yours: PitchLine): WordToneCheck {
  const a = wordToneOf(recording);
  const b = wordToneOf(yours);
  return { recording: a, yours: b, verdict: a === undefined || b === undefined ? 'unclear' : a === b ? 'same' : 'different' };
}

/** How a tone sounds, for its row. */
export const wordToneShape = (tone: WordTone): string => (tone === 1 ? 'starts low, then rises' : 'starts high, falls, then rises');

/** What the check found, in a sentence: shown under the rows, and read by VoiceOver. */
export function wordToneLabel(check: WordToneCheck): string {
  if (check.verdict === 'unclear') return 'Pitch not clear enough to say.';
  if (check.verdict === 'same') return `Same: both are tone ${check.recording}.`;
  return check.recording === 2
    ? 'Different: the recording is tone 2. Start higher on the stressed syllable, and let it fall.'
    : 'Different: the recording is tone 1. Start low on the stressed syllable, then rise.';
}
