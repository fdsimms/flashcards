/**
 * A note's picture (the Omnilanguage Icon field): a drawing in color Claude made of exactly the thing, or one of the
 * two older kinds that drawings are taking the place of (the owner's choice, 31 December 2026: drawings fit the word
 * better): one emoji, or a line drawing (a Tabler icon, or one Claude made). A drawing has to come from Opus or
 * Sonnet 5.6 or newer, and the owner sees each before it's written (the owner's choice, the same day, in place of no
 * drawing by Claude at all: that was for earlier models, whose near ones, a stadium for a running track, taught the
 * wrong word). Franki shows it with the meaning on an answer side, so the learner meets the picture with
 * what it stands for, and first on the meaning-to-word card's front, where the word is then
 * recalled from the thing itself and the English waits behind a tap (cards.ts).
 *
 * A drawing in color is `|`-separated shapes for a 120 by 120 box, back to front. Each is how it's painted, a space,
 * and SVG path data: `#dd4b3e~2.4 M...` is filled, with an ink outline 2.4 wide; `#dd4b3e M...` has no outline;
 * `~3 M...` is an ink line, and `~3#fff M...` a white one. A line drawing is path data alone, `|`-separated `d` strings
 * for a 24 by 24 box, drawn as round strokes in the text color.
 *
 * Only paint and path data are kept, never markup, so there is nothing to sanitize and nothing a card
 * could run: a value that is none of these is no picture at all. This is what the
 * card draws, whatever wrote it. The MCP and the note queue check a drawing by the same rule (`is_drawing`,
 * server/speech/franki_speech/icons.py). Who drew it can't be told from the value, so the MCP tells
 * Claude who may, and the note queue goes by the model that answered (`may_draw`). Pure, so it's tested.
 */

/** One shape of a drawing: its path, what it's filled with, and its line. It has at least one of the two. */
export interface Shape { d: string; fill?: string; line?: { color: string; width: number } }

/** What a drawing is on when its word isn't a noun: an arrow for something done, a tag for what something is like. */
export type Sign = 'verb' | 'adjective';

export type Picture = { emoji: string } | { paths: string[] } | { shapes: Shape[]; /** Unless it's a noun's, or a word's of another kind. */ sign?: Sign };

/** The box a line drawing's path data is written for. */
export const PICTURE_BOX = 24;
export const MAX_PATHS = 8;
export const MAX_DRAWING_LENGTH = 1200;
/** The same for a drawing in color. */
export const SHAPES_BOX = 120;
export const MAX_SHAPES = 80;
export const MAX_SHAPES_LENGTH = 4000;
const MAX_EMOJI_CODEPOINTS = 8;

/** The outline a shape has unless it names another. The pictures in practice are drawn with it too (reader/picture/ink.ts). */
export const INK = '#2a1c0b';
/** What a drawing is cut out of on a dark card, where its ink would be lost. */
export const PAPER_EDGE = '#fdf8ec';
const EDGE_WIDTH = 7;

// What an emoji is made of: pictographs, with the joiner, variation selector, keycap, skin tones and flag letters.
const EMOJI = /^(?:[←-⇿⌀-⏿①-➿⤀-⥿⬀-⯿〰〽㊗㊙\u{1f000}-\u{1faff}]|[‍️⃣])+$/u;
const JOINERS = /[‍️⃣]/gu;
// One path: it starts with a move, and holds only SVG's path commands and numbers.
const PATH = /^[Mm][MmLlHhVvCcSsQqTtAaZz0-9\s,.+\-eE]*$/;
// One shape of a drawing in color: its fill, its line or both, then a path that starts at a point of its own.
const SHAPE = /^(#[0-9a-f]{6}|#[0-9a-f]{3})?(?:~([0-9]{1,2}(?:\.[0-9])?)(#[0-9a-f]{6}|#[0-9a-f]{3})?)? (M[MmLlHhVvCcSsQqTtAaZz0-9\s,.+\-eE]*)$/;

export function isEmoji(value: string): boolean {
  const points = Array.from(value);
  return points.length > 0 && points.length <= MAX_EMOJI_CODEPOINTS && EMOJI.test(value) && value.replace(JOINERS, '') !== '';
}

/** A line drawing's paths, or null when the value isn't path data and nothing else. */
export function drawingPaths(value: string): string[] | null {
  if (!value || value.length > MAX_DRAWING_LENGTH) return null;
  const paths = value.split('|').map((p) => p.trim());
  return paths.length <= MAX_PATHS && paths.every((p) => PATH.test(p)) ? paths : null;
}

/** The shapes of a drawing in color, or null when the value isn't one. */
export function drawingShapes(value: string): Shape[] | null {
  if (!value || value.length > MAX_SHAPES_LENGTH) return null;
  const parts = value.split('|');
  if (parts.length > MAX_SHAPES) return null;
  const shapes: Shape[] = [];
  for (const part of parts) {
    const [, fill, width, color, d] = SHAPE.exec(part.trim()) ?? [];
    if (!d) return null;
    shapes.push({ d, ...(fill ? { fill } : {}), ...(width ? { line: { color: color ?? INK, width: Number(width) } } : {}) });
  }
  return shapes;
}

/** The picture an Icon field holds (as plain text), or null with none it can draw. */
export function parsePicture(raw: string): Picture | null {
  const value = raw.trim();
  if (isEmoji(value)) return { emoji: value };
  const paths = drawingPaths(value);
  if (paths) return { paths };
  const shapes = drawingShapes(value);
  return shapes ? { shapes } : null;
}

/**
 * The picture a note's cards show, from its Icon and PartOfSpeech. A verb's drawing is on a blue arrow and an adjective's
 * on a purple tag, so `to sleep` isn't taken for the bed, or `tall` for the man (the owner's choice, 31 December 2026,
 * over the word "verb" or "adjective" under the picture, and over a small symbol in its corner). A noun's is on nothing.
 */
export function notePicture(icon: string, partOfSpeech: string): Picture | null {
  const picture = parsePicture(icon), kind = partOfSpeech.trim().toLowerCase();
  return picture && 'shapes' in picture && (kind === 'verb' || kind === 'adjective') ? { ...picture, sign: kind } : picture;
}

/** The part of a drawing's plane that its sign takes up: left, top, width, height. The drawing's own box is 0 to `SHAPES_BOX`. */
export const SIGN_BOX = [-30, -20, 180, 160] as const;

/** Each sign, and how VoiceOver says it. The tag's hole is a hole: its circle goes round the other way, so it isn't filled. */
export const SIGNS: Record<Sign, { shape: Shape; said: string }> = {
  verb: { said: 'a verb', shape: { d: 'M-9,-14H121L147,60 121,134H-9Q-17,134 -17,126V-6Q-17,-14 -9,-14Z', fill: '#dcebfb', line: { color: '#2f7fd0', width: 5 } } },
  adjective: { said: 'an adjective', shape: { d: 'M132,-14H4L-26,18V102L4,134H132Q140,134 140,126V-6Q140,-14 132,-14ZM-17,60A6,6 0 1 1 -5,60 6,6 0 1 1 -17,60Z', fill: '#eadffa', line: { color: '#7b55b8', width: 5 } } },
};

/**
 * The paper a drawing is cut out of, to lay under it on a dark card: its filled shapes as one path, and its lines as one
 * for each width, with how wide to draw each. A few paths and not one for each shape, since a card is drawn between two taps.
 */
export function cutOut(shapes: readonly Shape[]): { d: string; filled: boolean; width: number }[] {
  const paper = new Map<number, string[]>();
  const add = (width: number, d: string) => paper.set(width, [...(paper.get(width) ?? []), d]);
  const filled = shapes.filter((s) => s.fill);
  for (const s of shapes) if (!s.fill && s.line) add(s.line.width + EDGE_WIDTH, s.d);
  return [
    ...(filled.length ? [{ d: filled.map((s) => s.d).join(' '), filled: true, width: Math.max(...filled.map((s) => s.line?.width ?? 0)) + EDGE_WIDTH }] : []),
    ...[...paper].map(([width, ds]) => ({ d: ds.join(' '), filled: false, width })),
  ];
}
