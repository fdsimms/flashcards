// Whether a Thai line was said almost level, and which way one word's pitch went (docs/read-and-listen/architecture.md,
// Speaking, "Almost level"). It only says that the voice moved or didn't, or that it clearly rose or fell: never that a tone
// was right, which a line's movement can't tell (it's as wide with every tone wrong). It reads the lines pitch.ts draws, so
// nothing new is measured or sent, and it's never a rating. Pure, so it's tested.
//
// Each number was set on recordings: 103 lines read by native speakers, the same lines flattened and re-toned, and the
// owner's own voice saying ten lines well, the same ten flat, and twelve words. None of the owner's ten good lines, one of
// them nearly all mid tones (มากินกาแฟกัน), moved less than 1.4, and none of the flat ones more than 0.91.
import type { PitchLine } from './pitch';

/** A line whose pitch moves less than this, in semitones (its spread around its own average), was said almost level. */
export const LEVEL = 1.2;
/** ... and the same line said by the voice moves at least this many times as much: a line of mid tones is meant to be level. */
const RECORDING_MOVES = 2;
/** At most this many lines of one conversation are picked out: more is a list of faults, and the first two are practice enough. */
export const MOST_LEVEL = 2;

/** How much a line's pitch moves: its spread around its own average, in semitones. */
export function movement(line: PitchLine): number {
  const st = line.points.flatMap((p) => (p ? [p.semitones] : []));
  const mean = st.reduce((a, b) => a + b, 0) / st.length;
  return Math.sqrt(st.reduce((a, b) => a + (b - mean) ** 2, 0) / st.length);
}

/** Whether a take is level enough to be worth recording the line to compare it with. */
export const seemsLevel = (yours: PitchLine): boolean => movement(yours) < LEVEL;

/** Whether a take was said almost level, where the recording of the same line isn't. */
export const saidLevel = (yours: PitchLine, recording: PitchLine): boolean =>
  seemsLevel(yours) && movement(recording) >= movement(yours) * RECORDING_MOVES;

/** The takes that seem level, the most level first. */
export function mostLevel<T extends { yours: PitchLine }>(takes: readonly T[]): T[] {
  return takes.filter((t) => seemsLevel(t.yours)).sort((a, b) => movement(a.yours) - movement(b.yours));
}

export type Way = 'rose' | 'fell' | 'unclear';

/** How much further a word's end is above its lowest point than below its highest, in semitones, to have risen. */
const ROSE = 1.2;
/** How much further down than up a word's pitch goes to have fallen. More, since a voice drifts down by itself: words said flat went up to 3.4 further down than up. */
const FELL = 4;

/**
 * Which way one word's pitch went, for two words told apart by a rising and a falling tone (เสือ, เสื้อ). A rising tone dips
 * before it climbs, often about as far, so a rise is judged by where the word ends: well above its lowest point and near
 * its highest. Its largest climb against its largest drop called a close copy of a native recording of หา unclear. A falling
 * tone climbs first, so a fall is the largest drop from any high point against the largest climb from any low one. A word
 * that did neither clearly is said to be unclear, rather than taken for the nearer of the two.
 */
export function whichWay(line: PitchLine): Way {
  let low = Infinity;
  let high = -Infinity;
  let up = 0;
  let down = 0;
  let end = 0;
  for (const p of line.points) {
    if (!p) continue;
    end = p.semitones;
    low = Math.min(low, end);
    high = Math.max(high, end);
    up = Math.max(up, end - low);
    down = Math.max(down, high - end);
  }
  return end - low - (high - end) > ROSE ? 'rose' : down - up > FELL ? 'fell' : 'unclear';
}
