/**
 * How a WaniKani card's content is laid out so all of it fits in the room the card has: about 450pt, or
 * 220 to 310 with a typed answer's keyboard up.
 *
 * Three layouts, each a `TierLayout` that `WaniKaniCard.tsx` draws from (so a size lives here once):
 * `full` is the roomy one (and the only one a lesson uses), `tight` drops the divider and the "Made up of"
 * caption, shrinks the characters and sets the parts on one line each, and `collapsed` is smaller still.
 * `chooseTier` picks the first that fits by estimating each one's
 * height, since measuring would mean laying a card out at the wrong size before correcting it.
 * The estimate is a guess at text widths and wraps, so the card keeps its scroll as a last resort.
 *
 * Pure, so it is tested (`tests/wanikani/cardFit.test.ts`). Text heights scale with the system text
 * size (`fontScale`); paddings and gaps don't.
 */
import { headwordSize } from '../core/headwordSize';
import { otherMeaningsLine, primaryMeaning, readingGroups, type Part, type Subject } from './subjects';

export type FitTier = 'full' | 'tight' | 'collapsed';
export const FIT_TIERS: readonly FitTier[] = ['full', 'tight', 'collapsed'];

export interface TierLayout {
  /** Above the two labels at the card's top corners, and under the last thing on the card. */
  padTop: number;
  padBottom: number;
  /** Beside the answer. The short layouts leave the card's edges to its icon buttons (`CardTools`). */
  padX: number;
  /** Between the characters and the answer; `full` draws a divider with `dividerGap` over it. */
  gap: number;
  divider: boolean;
  /** Between the corner labels and the characters with an answer under them (`frontGap`). Negative where the space inside the characters' own line is enough, or, in `collapsed`, to set them between the labels. */
  frontGap: number;
  /** The characters at their largest: alone on the card, and with the answer under them. A longer word is drawn smaller, to stay on one line. */
  question: number;
  front: number;
  /** The smallest they get, for a word too long for one line even so. */
  frontLeast: number;
  /** A radical's picture, alone and with the answer under it. */
  questionImage: number;
  frontImage: number;
  /** The "Made up of" caption, which the short layouts drop. */
  captions: boolean;
  /** Between the blocks of the details (made up of, meaning, reading). */
  blockGap: number;
  /** Between a field's label and what it holds. */
  fieldGap: number;
  /** Parts as one-line chips (characters beside the meaning), not tiles with the meaning under. */
  inlineParts: boolean;
  /** A part's characters. */
  partChar: number;
  /** Between parts. */
  partGap: number;
  meaning: number;
  /** A word's reading at its largest (a longer one is smaller, down to `WORD_READING_LEAST`), and each of a kanji's. */
  wordReading: number;
  reading: number;
}

export const TIER_LAYOUT: Record<FitTier, TierLayout> = {
  full: {
    padTop: 16, padBottom: 16, padX: 24, gap: 14, divider: true, frontGap: 2, question: 168, front: 100, frontLeast: 44, questionImage: 150, frontImage: 88, captions: true,
    blockGap: 22, fieldGap: 6, inlineParts: false, partChar: 24, partGap: 8, meaning: 34, wordReading: 48, reading: 32,
  },
  tight: {
    padTop: 12, padBottom: 10, padX: 44, gap: 8, divider: false, frontGap: -8, question: 132, front: 72, frontLeast: 34, questionImage: 112, frontImage: 60, captions: false,
    blockGap: 8, fieldGap: 2, inlineParts: true, partChar: 19, partGap: 6, meaning: 28, wordReading: 36, reading: 26,
  },
  collapsed: {
    padTop: 8, padBottom: 6, padX: 44, gap: 4, divider: false, frontGap: -22, question: 96, front: 46, frontLeast: 28, questionImage: 80, frontImage: 40, captions: false,
    blockGap: 4, fieldGap: 0, inlineParts: true, partChar: 18, partGap: 6, meaning: 21, wordReading: 26, reading: 20,
  },
};

/** Over the divider in `full`. */
export const DIVIDER_GAP = 12;
/** Left clear on each side of the characters drawn large, so they stand off the card's edges. A word too long for that at the smallest size gets the room up to `FRONT_PAD_X`. */
const FRONT_MARGIN = 36;
export const FRONT_PAD_X = 16;
/** A line of Japanese's height in em, which sits taller than Latin's. */
export const JA_LINE = 1.25;

/** What the learner's own synonyms are shown as, under the meaning. */
export function synonymsLine(synonyms: readonly string[]): string {
  return synonyms.length ? `${synonyms.length === 1 ? 'Your synonym' : 'Your synonyms'}: ${synonyms.join(', ')}` : '';
}

/** The size the characters are drawn at on a card `width` wide: as large as fits on one line. */
export function frontSize(characters: string, tier: FitTier, details: boolean, width: number, fontScale: number): number {
  const t = TIER_LAYOUT[tier];
  return headwordSize(characters, width - 2 * FRONT_MARGIN, fontScale, t.frontLeast, details ? t.front : t.question);
}

/** The height left for the question under the corner labels, on a card whose content has `height`. */
function questionRoom(tier: FitTier, height: number, fontScale: number): number {
  const t = TIER_LAYOUT[tier];
  return height - t.padTop - LABEL_LINE * fontScale - t.padBottom;
}

/** The size a question's characters are drawn at: as large as fits on one line, and in the height there is. */
export function questionSize(characters: string, tier: FitTier, width: number, height: number, fontScale: number): number {
  const tall = Math.floor(questionRoom(tier, height, fontScale) / (JA_LINE * fontScale));
  return Math.max(TIER_LAYOUT[tier].frontLeast, Math.min(tall, frontSize(characters, tier, false, width, fontScale)));
}

/** The same for a radical's picture. */
export function questionImageSize(tier: FitTier, height: number, fontScale: number): number {
  const t = TIER_LAYOUT[tier];
  return Math.max(t.frontImage, Math.min(t.questionImage, Math.floor(questionRoom(tier, height, fontScale))));
}

/** The widest corner label ("Vocabulary") with its margin: characters reaching past this would run into it. */
const CORNER_ROOM = 104;

/** The gap over the characters on an answer: the layout's own, unless the word is wide enough to run under the corner labels. */
export function frontGap(characters: string, tier: FitTier, width: number, fontScale: number): number {
  const wide = characters.length * frontSize(characters, tier, true, width, fontScale) > width / fontScale - 2 * CORNER_ROOM;
  return wide ? Math.max(2, TIER_LAYOUT[tier].frontGap) : TIER_LAYOUT[tier].frontGap;
}

/** The smallest a word's reading gets; one too long for a line even so wraps in its well. */
const WORD_READING_LEAST = 20;

/** The size a word's reading is drawn at: as large as fits on one line of its well. */
export function wordReadingSize(reading: string, tier: FitTier, width: number, fontScale: number): number {
  const t = TIER_LAYOUT[tier];
  return headwordSize(reading, width - 2 * t.padX - 2 * WELL_PAD_X, fontScale, WORD_READING_LEAST, t.wordReading);
}

/** What a card's answer side holds, as far as its size goes. */
export interface FitShape {
  /** The characters on the front, empty for a radical drawn as a picture. */
  front: string;
  /** An answer side is showing, so there are details under the front. */
  details: boolean;
  /** Each part of "Made up of", empty when it isn't shown. */
  parts: { chars: number; meaningChars: number }[];
  /** The meaning block: the primary meaning's length, the others' (joined), and the learner's synonyms'. Null when it isn't shown. */
  meaning: { primary: number; others: number; synonyms: number } | null;
  /** Each reading group: its label's length (0 for a word's, which has none) and its readings, joined. Empty when readings aren't shown. */
  readings: { label: number; text: string }[];
}

export function fitShape(subject: Subject, parts: Part[], opts: { showMeaning: boolean; showReading: boolean; synonyms: string[] }): FitShape {
  return {
    front: subject.characters ?? '',
    details: opts.showMeaning || opts.showReading,
    parts: opts.showMeaning ? parts.map((p) => ({ chars: p.characters?.length ?? (p.image ? 1 : 0), meaningChars: p.meaning.length })) : [],
    meaning: opts.showMeaning ? { primary: primaryMeaning(subject).length, others: otherMeaningsLine(subject).length, synonyms: synonymsLine(opts.synonyms).length } : null,
    readings: opts.showReading ? readingGroups(subject).map((g) => ({ label: g.type ? g.type.length : 0, text: g.readings.join('、') })) : [],
  };
}

/** Average width of a Latin glyph in em, and a line's height in em. */
const EM = 0.52;
const LINE = 1.2;
/** The line heights of the theme's `subhead`, `callout` and `footnote`: the corner labels, the other meanings, and the small print (labels, synonyms, a part's meaning). */
const LABEL_LINE = 20;
const OTHERS = { size: 16, line: 21 };
const SMALL = { size: 13, line: 18 };

/** The padding of the well a reading sits in (`WaniKaniCard`'s `SubjectDetails`). */
export const WELL_PAD_X = 16;
export const WELL_PAD_Y = 6;

function lines(chars: number, size: number, scale: number, width: number): number {
  return Math.max(1, Math.ceil((chars * size * scale * EM) / Math.max(1, width)));
}

/** How many rows items of the given widths take in a wrapping row. */
function rowCount(widths: number[], gap: number, width: number): number {
  let rows = 0;
  let used = 0;
  for (const w of widths) {
    if (rows === 0 || (used > 0 && used + gap + w > width)) { rows += 1; used = w; } else used += gap + w;
  }
  return rows;
}

/** The height a layout needs for a shape, in pt, at a card `width` wide and a system text scale. */
export function tierHeight(shape: FitShape, tier: FitTier, width: number, fontScale: number): number {
  const t = TIER_LAYOUT[tier];
  const s = fontScale;
  const inner = Math.max(1, width - 2 * t.padX);
  const image = shape.details ? t.frontImage : t.questionImage;
  const size = frontSize(shape.front, tier, shape.details, width, s);
  const front = shape.front ? Math.ceil((shape.front.length * size * s) / Math.max(1, width - 2 * FRONT_PAD_X)) * size * JA_LINE * s : image;
  const labels = t.padTop + LABEL_LINE * s;
  if (!shape.details) return labels + front + t.padBottom;
  const total = labels + frontGap(shape.front, tier, width, s) + front + t.gap + (t.divider ? DIVIDER_GAP + 1 : 0) + t.padBottom;

  const blocks: number[] = [];
  if (shape.parts.length) {
    const chipH = t.inlineParts
      ? Math.max(t.partChar * JA_LINE * s, SMALL.line * s) + 8 + 4
      : Math.max(44, t.partChar * JA_LINE * s + SMALL.line * s + 12 + 4);
    const widths = shape.parts.map((p) => {
      const ch = p.chars * t.partChar * s;
      const mean = p.meaningChars * (p.chars ? SMALL.size : OTHERS.size) * s * EM;
      return t.inlineParts ? 20 + 4 + ch + (p.chars ? 6 : 0) + mean : Math.max(72, 24 + 4 + Math.max(ch, mean));
    });
    const rows = rowCount(widths, t.partGap, inner);
    blocks.push((t.captions ? SMALL.line * s + t.fieldGap : 0) + rows * chipH + (rows - 1) * t.partGap);
  }
  if (shape.meaning) {
    const m = shape.meaning;
    blocks.push(
      lines(m.primary, t.meaning, s, inner) * t.meaning * LINE * s
      + (m.others ? lines(m.others, OTHERS.size, s, inner) * OTHERS.line * s : 0)
      + (m.synonyms ? lines(m.synonyms, SMALL.size, s, inner) * SMALL.line * s : 0),
    );
  }
  if (shape.readings.length) {
    const groups = shape.readings.map((g) => {
      const ja = g.label ? t.reading : wordReadingSize(g.text, tier, width, s);
      const w = Math.max(g.label * 7.5 * s, g.text.length * ja * s);
      const wraps = Math.max(1, Math.ceil(w / Math.max(1, inner - 2 * WELL_PAD_X)));
      return { w: Math.min(inner, w + 2 * WELL_PAD_X), h: (g.label ? SMALL.line * s : 0) + wraps * ja * JA_LINE * s + 2 * WELL_PAD_Y };
    });
    const rows = rowCount(groups.map((g) => g.w), 8, inner);
    blocks.push(rows * Math.max(...groups.map((g) => g.h)) + (rows - 1) * 8);
  }
  return total + blocks.reduce((a, b) => a + b, 0) + t.blockGap * Math.max(0, blocks.length - 1);
}

/**
 * The first layout whose height fits the card's scrolling area (`room`), else the smallest. A lesson
 * keeps `full`: it is read, not typed over, and its mnemonics scroll anyway. `compact` (the keyboard is up) starts
 * at `tight`, whose sides are clear for the icon buttons; with no `room` measured yet the first of them is the guess.
 */
export function chooseTier(shape: FitShape, room: { width: number; height: number } | null, opts: { fontScale: number; lesson: boolean; compact: boolean }): FitTier {
  if (opts.lesson) return 'full';
  const tiers = opts.compact ? FIT_TIERS.slice(1) : FIT_TIERS;
  if (!room) return tiers[0];
  return tiers.find((tier) => tierHeight(shape, tier, room.width, opts.fontScale) <= room.height) ?? 'collapsed';
}
