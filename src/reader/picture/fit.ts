// How the two pictures of a conversation about one (docs/read-and-listen/architecture.md, "Describing a picture") share
// the screen with its lines. Pure, so it's tested.
import { HEIGHT, WIDTH } from './layout';

/** A picture's width over its height. */
export const SHAPE = WIDTH / HEIGHT;
/** How much of the width the friend's drawing takes under the learner's picture. */
const DRAWING_SHARE = 0.46;
export const DRAWING_WIDTH = `${DRAWING_SHARE * 100}%` as const;

/** A window this wide has room for two pictures side by side, each about as big as a phone's one. */
const WIDE = 620;
/** What a conversation needs besides its pictures: the header, the newest lines, and the buttons under them. */
const REST = 440;
/** With text larger than this the lines need the room more than the pictures do. */
const LARGE_TEXT = 1.3;
/** The most of the height a picture takes when they're side by side. */
const TALLEST = 0.34;

/** What a stall takes with the keyboard up and what could be said showing: the header, the picture, those lines and the box. */
const TYPING = 450;

/** Whether what could be said at a stall fits over the keyboard with the picture still in view. On a small phone it doesn't. */
export const linesOverKeyboard = (height: number, keyboard: number): boolean => height - keyboard >= TYPING;

/** Whether How it went has its two pictures side by side. */
export const besideAtEnd = (width: number): boolean => width >= WIDE;

/**
 * Over a conversation, the learner's picture is as wide as the page with the friend's drawing under it, or the two are
 * side by side where that would leave the lines too little room: on a small phone, with large text, and while the
 * keyboard is up. `widest` is how wide each is at most then. It goes by the window rather than by the room left on the
 * page, which changes with every line heard, or the pictures would jump about while someone talks.
 */
export function fitInTalk({ width, height, textScale, keyboard }: { width: number; height: number; textScale: number; keyboard: number }): { beside: boolean; widest: number } {
  const stacked = (width * (1 + DRAWING_SHARE)) / SHAPE;
  return {
    beside: keyboard > 0 || besideAtEnd(width) || textScale > LARGE_TEXT || height - stacked < REST,
    widest: Math.round((height - keyboard) * TALLEST * SHAPE),
  };
}
