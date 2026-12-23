// The tone check under Record yourself's pitch line (docs/read-and-listen/architecture.md, Speaking,
// "Tone check"): for a Thai word, each syllable's tone as the romanization writes it, and whether
// the take's line runs close to the card recording's there. It compares the two lines and never names
// a shape heard in either: a name has a cutoff, so two near-identical lines got two different names,
// and a level read against one short word's middle called a mid tone high. A guide and never a score,
// and never a rating: nothing here reaches a card. It reads the lines pitch.ts already drew, so
// nothing new is measured or sent. Pure, so it's tested.
import type { PitchLine, PitchPoint } from './pitch';
import { toneOf, toneSpans, type Tone } from './toneColors';

export type SyllableCheck = {
  syllable: string;
  /** The syllable's tone, from its tone mark; none is mid. */
  tone: Tone | 'mid';
  /** 'close', 'different', or 'unclear' when either line has too little voice there. */
  verdict: 'close' | 'different' | 'unclear';
};

/** Fewer voiced points than this in a syllable (60 ms) is too little to compare. */
const MIN_POINTS = 6;
/** How many points each syllable is compared at, however long it was said. */
const SAMPLES = 20;
/** Lines further apart than this (root mean square, in semitones) across a syllable are different. */
const DIFFERENT = 1.5;
/** The most the take's range is stretched or shrunk to meet the recording's: a voice that moves half as far still counts. */
const MAX_GAIN = 2;

type Run = { t: number; semitones: number }[];

/** The line's voiced runs: the stretches between gaps in the voice. */
function runs(points: readonly PitchPoint[]): Run[] {
  const out: Run[] = [];
  let current: Run = [];
  for (const p of points) {
    if (p) { current.push(p); continue; }
    if (current.length) out.push(current);
    current = [];
  }
  if (current.length) out.push(current);
  return out;
}

/**
 * The line cut into `count` syllables: its voiced runs when there are as many runs as syllables
 * (a gap in the voice between each, as a stop consonant makes), else equal stretches of the line.
 */
export function syllableStretches(line: PitchLine, count: number): Run[] {
  if (count < 1) return [];
  const voiced = runs(line.points);
  if (voiced.length === count) return voiced;
  const all = voiced.flat();
  return Array.from({ length: count }, (_, i) => all.filter((p) => p.t >= i / count && (i === count - 1 ? p.t <= 1 : p.t < (i + 1) / count)));
}

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

/** A syllable's pitch at `SAMPLES` even steps through it, or null for too little voice to say. */
function sampled(run: Run | undefined): number[] | null {
  if (!run || run.length < MIN_POINTS) return null;
  return Array.from({ length: SAMPLES }, (_, i) => {
    const x = (i / (SAMPLES - 1)) * (run.length - 1);
    const below = Math.floor(x);
    const above = Math.min(below + 1, run.length - 1);
    return run[below].semitones + (run[above].semitones - run[below].semitones) * (x - below);
  });
}

const spread = (xs: number[]): number => {
  const middle = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - middle) ** 2)));
};

/**
 * Each syllable's tone, and whether the take runs close to the recording there. The take is first
 * moved and stretched to the recording's level and range, once for the whole word, so a voice that
 * sits or moves differently isn't a miss, while one syllable out of step with the others still is.
 */
export function toneCheck(recording: PitchLine, yours: PitchLine, syllables: readonly string[]): SyllableCheck[] {
  const theirs = syllableStretches(recording, syllables.length);
  const mine = syllableStretches(yours, syllables.length);
  const pairs = syllables.map((_, i) => {
    const a = sampled(theirs[i]);
    const b = sampled(mine[i]);
    return a && b ? { a, b } : null;
  });
  const a = pairs.flatMap((p) => p?.a ?? []);
  const b = pairs.flatMap((p) => p?.b ?? []);
  const moves = b.length ? spread(b) : 0;
  const gain = moves > 0 ? Math.min(MAX_GAIN, Math.max(1 / MAX_GAIN, spread(a) / moves)) : 1;
  const shift = a.length ? mean(a) - gain * mean(b) : 0;
  return syllables.map((syllable, i) => {
    const pair = pairs[i];
    const apart = pair ? Math.sqrt(mean(pair.a.map((x, j) => (x - (pair.b[j] * gain + shift)) ** 2))) : null;
    return { syllable, tone: toneOf(syllable) ?? 'mid', verdict: apart === null ? 'unclear' : apart > DIFFERENT ? 'different' : 'close' };
  });
}

/** A Thai word's syllables from its romanization (phûu-yǐng: phûu, yǐng), as the chart's caption splits them. */
export function thaiSyllables(roman: string): string[] {
  return toneSpans(roman.replace(/\s+/g, ' ').trim())
    .map((s) => s.text.replace(/[\s-]+$/u, ''))
    .filter((s) => /\p{L}/u.test(s));
}

/** What a syllable's box says of the take. */
export const toneVerdict: Record<SyllableCheck['verdict'], string> = {
  close: 'Close to the recording',
  different: 'Different from the recording',
  unclear: 'Pitch not clear enough to say',
};

/** The checks in one sentence for VoiceOver: "jon, mid tone: close to the recording". */
export function toneCheckLabel(checks: readonly SyllableCheck[]): string {
  return checks.map((c) => `${c.syllable}, ${c.tone} tone: ${toneVerdict[c.verdict].toLowerCase()}`).join('. ');
}
