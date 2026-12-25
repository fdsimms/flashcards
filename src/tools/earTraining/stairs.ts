import { semitonesOf, type EarStep, type EarMode, type Scale } from './questions';

/**
 * Ear training's answers drawn as a staircase, as in Tinpan (songbook src/core/earStairs.ts): each step of the key is a
 * bar, taller the higher it sounds, so how far apart two are is something to see. What has no bar of its own (a note or
 * chord outside the key, a second chord on the same number) floats over the stairs where it belongs. src/ui/EarStairs.tsx draws it.
 */

export interface Stair {
  /** The answer it is. */
  label: string;
  /** Semitones above the lower 1; the 1 at the top of the scale is 12. */
  semitones: number;
  /** Whether it's one of the answers on this step. The others hold their place, faint. */
  asked: boolean;
  /** A tile over the stairs rather than a bar standing on the floor. */
  floating: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Stairs { steps: Stair[]; height: number }

/** Between two bars, and between a floating tile and what's under it. */
const GAP = 6;
/** The lower 1's height, how much taller each half step is, and a tile's height: on an ordinary screen, and on a short one, where they'd leave no room for the question. */
const TALL = { first: 74, halfStep: 11, tile: 44 };
const SHORT = { first: 50, halfStep: 7, tile: 34 };
const TILE_WIDTH = 38;
/** How far outside a step a tap still counts as on it: the bars are narrow, and the gaps between them aren't misses. */
const REACH = 22;

const COLUMNS: Record<EarMode, Record<Scale, readonly string[]>> = {
  notes: { major: ['1', '2', '3', '4', '5', '6', '7'], minor: ['1', '2', 'b3', '4', '5', 'b6', 'b7'] },
  chords: { major: ['1', '2m', '3m', '4', '5', '6m', '7dim'], minor: ['1m', '2dim', 'b3', '4m', '5m', 'b6', 'b7'] },
};

/** The staircase for a step's answers, `width` points across. Its height doesn't depend on the width, so nothing moves when that's measured. */
export function stairsFor(mode: EarMode, { scale, choices }: Pick<EarStep, 'scale' | 'choices'>, width: number, short = false): Stairs {
  const { first, halfStep, tile } = short ? SHORT : TALL;
  const barHeight = (semitones: number) => first + semitones * halfStep;
  const bars = COLUMNS[mode][scale].map((label) => ({ label, semitones: semitonesOf(label), asked: choices.includes(label) }));
  // Notes have the 1 at the top too, where a tune going up comes home. Either one answers "1".
  if (mode === 'notes') bars.push({ label: '1', semitones: 12, asked: choices.includes('1') });
  const pitch = (width + GAP) / bars.length;
  const tileWidth = Math.max(0, Math.min(TILE_WIDTH, pitch - 4));

  /** Each tile's middle, in bars from the left, and how high its bottom is over the floor. */
  const tiles: { label: string; semitones: number; at: number; bottom: number }[] = [];
  const over = choices.filter((l) => !bars.some((b) => b.label === l)).sort((a, b) => semitonesOf(a) - semitonesOf(b));
  for (const label of over) {
    const semitones = semitonesOf(label);
    const own = bars.findIndex((b) => b.semitones === semitones);
    const above = bars.findIndex((b) => b.semitones > semitones);
    // Over the bar with its number, or between the two it sounds between; past the last bar, at the right edge.
    const at = own >= 0 ? own : above > 0 ? above - 0.5 : bars.length - 1;
    let bottom = Math.max(...bars.filter((_, i) => Math.abs(i - at) < 1).map((b) => barHeight(b.semitones))) + GAP;
    // Clear of the tiles already there: over the lowest one it would touch, and again until there's none.
    for (;;) {
      const hit = tiles.find((t) => Math.abs(t.at - at) < 1 && bottom < t.bottom + tile + GAP && t.bottom < bottom + tile + GAP);
      if (!hit) break;
      bottom = hit.bottom + tile + GAP;
    }
    tiles.push({ label, semitones, at, bottom });
  }
  const height = Math.max(barHeight(bars[bars.length - 1].semitones), ...tiles.map((t) => t.bottom + tile));
  return {
    height,
    steps: [
      ...bars.map((b, i) => ({ ...b, floating: false, x: i * pitch, y: height - barHeight(b.semitones), width: Math.max(0, pitch - GAP), height: barHeight(b.semitones) })),
      ...tiles.map((t) => ({ label: t.label, semitones: t.semitones, asked: true, floating: true, x: Math.max(0, Math.min(width - tileWidth, (t.at + 0.5) * pitch - GAP / 2 - tileWidth / 2)), y: height - t.bottom - tile, width: tileWidth, height: tile })),
    ],
  };
}

/** The step a tap at `x`, `y` means: the nearest, within `REACH`. Undefined when that one isn't an answer here, or none is near. */
export function stairAt(stairs: Stairs, x: number, y: number): Stair | undefined {
  let best: Stair | undefined;
  let bestAway = REACH;
  for (const s of stairs.steps) {
    const away = Math.hypot(Math.max(s.x - x, 0, x - (s.x + s.width)), Math.max(s.y - y, 0, y - (s.y + s.height)));
    if (away <= bestAway && (!best || away < bestAway)) {
      best = s;
      bestAway = away;
    }
  }
  return best?.asked ? best : undefined;
}

/** How each kind of chord is read out, longest first where one ends with another. */
const SAID: readonly [RegExp, string][] = [[/⁷$/, ' seven'], [/maj7$/, ' major seven'], [/m7$/, ' minor seven'], [/sus(\d)$/, ' sus $1'], [/dim$/, ' diminished'], [/m$/, ' minor']];

/** A step's name for VoiceOver: "flat 3", "6 minor", "1 over 3", and "high 1" for the one at the top. */
export const stairName = ({ label, semitones }: Pick<Stair, 'label' | 'semitones'>): string =>
  `${semitones === 12 ? 'high ' : ''}${label.split('/').map((part) => SAID.reduce((s, [kind, said]) => s.replace(kind, said), part.replace(/^b/, 'flat '))).join(' over ')}`;

/** The note at the bottom of an inversion: "3" for "1/3". Undefined for a chord on its own root, and for a note. */
export const bassOf = (label: string): string | undefined => label.split('/')[1];

/**
 * How it's written on a tile: its number, then under it the kind of 7th or sus chord it is ("4" and "maj7", "2m" and "7"),
 * which would be too small to read beside it. No kind for anything else, which goes on one line.
 */
export function tileLines(label: string): { number: string; kind?: string } {
  const m = /^(b?\d)(⁷|maj7|sus\d)$/.exec(label) ?? /^(b?\dm)(7)$/.exec(label);
  return m ? { number: m[1], kind: m[2] === '⁷' ? '7' : m[2] } : { number: label };
}

/** The number, 1 to 7, whose color a note or a chord has: "b3" and "3m" are 3. */
export const numberOf = (label: string): number => Number(/[1-7]/.exec(label)?.[0] ?? 1);

/** Whether a note or a chord's root is flat, drawn as an outline in its number's color so it's never taken for the plain one. */
export const isFlat = (label: string): boolean => label.startsWith('b');
