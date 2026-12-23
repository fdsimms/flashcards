// The word tone check under Record yourself's pitch line (docs/read-and-listen/architecture.md, Speaking,
// "Word tone check"): for a Norwegian word of two syllables or more, which of the two word tones the
// card's recording has and which the take has. In East Norwegian (Oslo's), tone 1
// starts low on the stressed syllable and rises; tone 2 starts high there and falls before it rises
// (bønder, farmers, is tone 1; bønner, beans, is tone 2). Like the Thai tone check (toneCheck.ts) it
// compares the take with a native speaker's recording, or with the tone dictionary (norwegianTones.ts) when there
// is none (an Azure voice's word tones are often wrong) or its pitch can't be read, and it's a guide, never a score or a rating: nothing here reaches a card. Pure, so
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
  /** The word's tones in the tone dictionary (norwegianTones.ts): one, both for a homograph, none when it isn't there. */
  dictionary: readonly WordTone[];
  recording: WordTone | undefined;
  yours: WordTone | undefined;
  /** What the take was compared with: the recording, else the dictionary's one tone, else nothing. */
  against: 'recording' | 'dictionary' | null;
  verdict: 'same' | 'different' | 'unclear';
};

/**
 * The recording's word tone and the take's, and whether they're the same. When the recording's pitch
 * can't be read (or there's none to read), the take is compared with the dictionary's tone instead,
 * where it has just one: a homograph's two leave it unclear rather than guess.
 */
export function wordToneCheck(recording: PitchLine | null, yours: PitchLine, dictionary: readonly WordTone[]): WordToneCheck {
  const a = recording ? wordToneOf(recording) : undefined;
  const b = wordToneOf(yours);
  const fallback = dictionary.length === 1 ? dictionary[0] : undefined;
  const target = a ?? fallback;
  const against = a !== undefined ? 'recording' : fallback !== undefined ? 'dictionary' : null;
  return { dictionary, recording: a, yours: b, against, verdict: target === undefined || b === undefined ? 'unclear' : target === b ? 'same' : 'different' };
}

/** How a tone sounds, for its row. */
export const wordToneShape = (tone: WordTone): string => (tone === 1 ? 'starts low, then rises' : 'starts high, falls, then rises');

/** What the check found, in a sentence: shown under the rows, and read by VoiceOver. */
export function wordToneLabel(check: WordToneCheck): string {
  if (check.verdict === 'unclear') return 'Pitch not clear enough to say.';
  const target = check.against === 'recording' ? check.recording : check.dictionary[0];
  if (check.verdict === 'same') return check.against === 'recording' ? `Same: both are tone ${target}.` : `Same: tone ${target}, as the dictionary has it.`;
  const whose = check.against === 'recording' ? `the recording is tone ${target}` : `the dictionary has tone ${target}`;
  return target === 2
    ? `Different: ${whose}. Start higher on the stressed syllable, and let it fall.`
    : `Different: ${whose}. Start low on the stressed syllable, then rise.`;
}
