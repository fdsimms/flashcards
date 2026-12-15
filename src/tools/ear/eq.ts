/**
 * Production ear's first question: one band of noise turned up. Everything here is pure, so the
 * question, its answer and the sound it plays are tested; `clip.ts` makes the sound and the screen
 * (src/ui/tools/EarTool.tsx) only plays it. Nothing here touches a card.
 */

export type BandId = 'low' | 'mid' | 'high';

export interface Band {
  id: BandId;
  /** The choice's label. */
  label: string;
  /** The band's center. */
  hz: number;
  /** What it's called after an answer: "about 125 Hz". */
  name: string;
  /** What it's like, in everyday terms, then how it sounds. */
  like: string;
  sounds: string;
}

/** How far the band is turned up and how wide it is. Wide and loud on purpose: the first rung of the ladder. */
export const BOOST_DB = 15;
export const WIDTH_OCTAVES = 2;

export const BANDS: Band[] = [
  { id: 'low', label: 'Low', hz: 125, name: 'about 125 Hz', like: 'Like a stereo with the bass turned all the way up.', sounds: 'Sounds boomy and thumpy.' },
  { id: 'mid', label: 'Mid', hz: 1000, name: 'about 1 kHz', like: 'Like talking with your hands cupped around your mouth, or an old phone call.', sounds: 'Sounds honky and nasal.' },
  { id: 'high', label: 'High', hz: 4000, name: 'about 4 kHz', like: 'Like the s sounds and cymbals getting more cutting.', sounds: 'Sounds bright and sharp.' },
];

export function bandById(id: BandId): Band {
  return BANDS.find((b) => b.id === id)!;
}

/** A question: which band is turned up, and the seed of the noise it's heard in, so the same question sounds the same each time it's played. */
export interface EarQuestion {
  band: BandId;
  seed: number;
}

/** One question asked, which band, and whether it was heard right. */
export interface EarAnswer {
  band: BandId;
  right: boolean;
}

export const ROUND_LENGTH = 10;

/** Names a question the way the missed-question retry and the recently asked list do: by band, since the noise is new every time. */
export function questionKey(q: EarQuestion): string {
  return q.band;
}

/** The patterns a question is tallied against (marks.ts): its band, so the bands missed lately come up more. */
export function earPatterns(q: EarQuestion): string[] {
  return [`band:${q.band}`];
}

/** A random question, never the band of `previous` again. */
export function drawEar(previous: BandId | undefined, random: () => number = Math.random): EarQuestion {
  const choices = BANDS.filter((b) => b.id !== previous);
  const band = choices[Math.floor(random() * choices.length)]!.id;
  return { band, seed: Math.floor(random() * 0x7fffffff) };
}

/** What a round came to for one band. */
export interface BandResult {
  band: BandId;
  label: string;
  asked: number;
  right: number;
}

/** A round's answers by band, the weakest first (the lowest share right, then the most asked); a band not asked isn't listed. */
export function roundResults(answers: EarAnswer[]): BandResult[] {
  const out: BandResult[] = [];
  for (const b of BANDS) {
    const mine = answers.filter((a) => a.band === b.id);
    if (mine.length) out.push({ band: b.id, label: b.label, asked: mine.length, right: mine.filter((a) => a.right).length });
  }
  return out.sort((a, b) => a.right / a.asked - b.right / b.asked || b.asked - a.asked);
}

/** The band to offer practicing on its own after a round: the weakest, if it was missed at all. */
export function weakestBand(results: BandResult[]): BandResult | undefined {
  const first = results[0];
  return first && first.right < first.asked ? first : undefined;
}

/** The lowest and highest frequency the curve under an answer spans. */
export const CURVE_FROM_HZ = 20;
export const CURVE_TO_HZ = 20000;

/**
 * The shape of a band turned up, for the picture after an answer: `count` points from 20 Hz to 20 kHz
 * on a log scale (`at` is 0 to 1 along it), each with its boost in dB. A smooth bell of the band's
 * width, drawn to show where the boost sits, not measured from the sound.
 */
export function boostCurve(band: BandId, count = 48): { at: number; db: number }[] {
  const center = Math.log2(bandById(band).hz);
  const from = Math.log2(CURVE_FROM_HZ);
  const span = Math.log2(CURVE_TO_HZ) - from;
  // A bell whose full width at half its height is the band's width.
  const sigma = WIDTH_OCTAVES / (2 * Math.sqrt(2 * Math.LN2));
  return Array.from({ length: count }, (_, i) => {
    const at = i / (count - 1);
    const octaves = from + at * span - center;
    return { at, db: BOOST_DB * Math.exp(-(octaves * octaves) / (2 * sigma * sigma)) };
  });
}
