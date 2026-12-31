// A line's words under its pitch: each where the recording says it, a Thai word in its tones' colors. The times are Azure's
// (Read & Listen's server, X-Word-Times). Pure, so it's tested; src/ui/PitchChart.tsx draws them.
import type { PitchLine } from './pitch';
import { thaiToneSpans } from './thaiClass';
import { toneSpans, type Tone, type ToneSpan } from './toneColors';

/** When each of a line's words, spaces and punctuation is said, [start, end] in milliseconds into its recording; null for one that isn't. */
export type WordTimes = ([number, number] | null)[];

/** A word under the chart: its text, each piece with the tone it's colored by, and where along the chart its middle is (0 to 1). */
export interface PitchWord {
  spans: ToneSpan[];
  at: number;
}

/** The server's X-Word-Times for `count` words. Null from an older server, one with no times, and anything that isn't times. */
export function parseWordTimes(header: string | null | undefined, count: number): WordTimes | null {
  if (!header) return null;
  try {
    const got: unknown = JSON.parse(header);
    const isTime = (t: unknown) => t === null || (Array.isArray(t) && t.length === 2 && t.every((ms) => typeof ms === 'number' && Number.isFinite(ms)));
    return Array.isArray(got) && got.length === count && got.every(isTime) ? (got as WordTimes) : null;
  } catch {
    return null;
  }
}

/** The tone letters Wiktionary's Thai IPA writes after a syllable (thai_romanization.py has the same). Mid is ˧, which isn't colored. */
const TONE_LETTERS: Record<string, Tone | undefined> = { '˨˩': 'low', '˥˩': 'falling', '˦˥': 'high', '˩˩˦': 'rising' };

/** The tones in a Thai IPA transcription (/sɯa̯˩˩˦/), a syllable each; undefined for mid. */
const ipaTones = (ipa: string): (Tone | undefined)[] => (ipa.match(/[˥˦˧˨˩]+/gu) ?? []).map((letters) => TONE_LETTERS[letters]);

/**
 * A Thai word's text with each syllable's tone, from its romanization or, with none, its IPA. A word whose syllables can't be
 * told apart in its letters stays one piece with no color, unless they all have the same tone: never a guess.
 */
export function toneColored(word: { text: string; translit?: string | null; ipa?: string | null }): ToneSpan[] {
  const { text, translit, ipa } = word;
  // Two readings (gâo / kâo) aren't one.
  const roman = translit && !/[/,;]/.test(translit) ? translit : '';
  const tones = roman ? toneSpans(roman).filter((s) => /\p{L}/u.test(s.text)).map((s) => s.tone) : ipaTones(ipa ?? '');
  if (tones.length && tones.every((t) => t === tones[0])) return [{ text, ...(tones[0] ? { tone: tones[0] } : null) }];
  return (roman && thaiToneSpans(text, roman)) || [{ text }];
}

/** A Thai line's words where `recording` says them. */
export function pitchWords(words: readonly { text: string; translit?: string | null; ipa?: string | null }[], times: WordTimes, recording: Pick<PitchLine, 'start' | 'seconds'>): PitchWord[] {
  return words.flatMap((w, i) => {
    const time = times[i];
    if (!time || !recording.seconds) return [];
    const middle = (time[0] + time[1]) / 2000;
    return [{ spans: toneColored(w), at: Math.max(0, Math.min(1, (middle - recording.start) / recording.seconds)) }];
  });
}

/** Between two words beside each other. */
const GAP = 6;
/** The furthest a word is moved from its place on the line before it's worth another row. */
const NEAR = 12;
const MOST_ROWS = 3;

/** Lays out words that share a row: each as near its place as the others leave room for. Null when they don't fit. */
function oneRow(words: readonly { width: number; at: number }[], total: number): number[] | null {
  if (words.reduce((sum, w) => sum + w.width, GAP * (words.length - 1)) > total) return null;
  const left: number[] = [];
  let from = 0;
  for (const w of words) {
    const x = Math.max(from, Math.min(total - w.width, w.at * total - w.width / 2));
    left.push(x);
    from = x + w.width + GAP;
  }
  // Pushed past the end by the ones before them: they're all moved back.
  let to = total;
  for (let i = words.length - 1; i >= 0; i--) {
    left[i] = Math.min(left[i]!, to - words[i]!.width);
    to = left[i]! - GAP;
  }
  return left;
}

/**
 * Where each word goes under a chart `total` wide: its row, and how far from the left. A short line's words fit in one row;
 * a longer one's take turns in two or three, so each stays under its own part of the line. Null when even three can't hold them.
 */
export function placeWords(words: readonly { width: number; at: number }[], total: number): { row: number; left: number }[] | null {
  let fits: { row: number; left: number }[] | null = null;
  for (let rows = 1; rows <= MOST_ROWS; rows++) {
    const placed: { row: number; left: number }[] = [];
    for (let row = 0; row < rows; row++) {
      const mine = words.map((w, i) => ({ ...w, i })).filter((w) => w.i % rows === row);
      const left = oneRow(mine, total);
      left?.forEach((x, k) => { placed[mine[k]!.i] = { row, left: x }; });
      if (!left) break;
    }
    if (placed.filter(Boolean).length !== words.length) continue;
    fits = placed;
    if (placed.every(({ left }, i) => Math.abs(left + words[i]!.width / 2 - words[i]!.at * total) <= Math.max(NEAR, words[i]!.width / 2))) break;
  }
  return fits;
}
