// How the two pictures of a conversation about one (docs/read-and-listen/architecture.md, "Describing a picture") share
// the screen with its lines. Pure, so it's tested.
import { BAR_HEIGHT, BAR_WIDTH } from './bar';
import { HEIGHT, WIDTH } from './layout';
import { PAD_HEIGHT, PAD_TOP, PAD_WIDTH } from './pad';
import { STAGE_HEIGHT, STAGE_WIDTH } from './stage';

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

/** The least height under a picture that shows anything readable of the lines. */
const LEAST_LINES = 44;

/**
 * Whether the lines under a picture have room to be shown. The menu at the bar leaves them a strip a few points tall,
 * where bits of them scrolled past, so they're hidden until there's room again.
 */
export const linesShow = (height: number): boolean => height >= LEAST_LINES;

/** The bar's width over its height. */
export const BAR_SHAPE = BAR_WIDTH / BAR_HEIGHT;
/** The most of the height the bar takes, and the least room for what's beside it once it's narrower than the page. */
const BAR_TALLEST = 0.36, BESIDE = 114;
/** Nearly as wide as the page, it's as wide, where that leaves this much under it: on a small phone it doesn't. */
const NEARLY = 0.9, UNDER = 460;

/** The menu's rows of four stand over the microphone where there's this much height, or eight in a row where it's this wide; otherwise they're one row to scroll along. */
const TWO_ROWS = 760, ONE_ROW = 700;
/** How the menu at the bar (BarPointed.tsx) is laid out: how many across, or in a row that scrolls. */
export function menuFits({ width, height, textScale, keyboard }: { width: number; height: number; textScale: number; keyboard: number }): { across: number; scrolls: boolean } {
  const across = width >= ONE_ROW ? 8 : 4;
  return { across, scrolls: across === 4 && (!!keyboard || height < TWO_ROWS || textScale > 1.3) };
}

/**
 * The same for the bar (BarTalk.tsx), which has words in its bubbles and so stays as big as it can: as wide as the page, or
 * as the height leaves room for, with what's otherwise under it beside it then.
 */
export function fitBar({ width, height, keyboard }: { width: number; height: number; keyboard: number }): { beside: boolean; wide: number } {
  const most = Math.round((height - keyboard) * BAR_TALLEST * BAR_SHAPE), beside = most < width * NEARLY || height - width / BAR_SHAPE < UNDER;
  return { beside, wide: beside ? Math.min(most, width - BESIDE) : width };
}

/** The most of the height a lesson's picture takes, and what the lines and the buttons under it need to have before the tutor is left out of it. */
const PAD_TALLEST = 0.42, UNDER_PAD = 390;
/** A lesson's picture (PadView.tsx), with words and drawings on it to read, so it keeps its width: where there's less height, it's the pad alone (`only`). */
export function fitPad({ width, height, textScale, keyboard }: { width: number; height: number; textScale: number; keyboard: number }): { only: boolean; wide: number } {
  const wide = Math.min(width, Math.round(height * PAD_TALLEST * (PAD_WIDTH / PAD_HEIGHT)));
  const only = keyboard > 0 || textScale > LARGE_TEXT || height - (wide * PAD_HEIGHT) / PAD_WIDTH < UNDER_PAD;
  return { only, wide: only ? Math.min(width, Math.round((height - keyboard) * PAD_TALLEST * (PAD_WIDTH / (PAD_HEIGHT - PAD_TOP)))) : wide };
}

/** The most of the height the place of a role-play takes: it's only to look at, so it gives way to the lines. */
const STAGE_TALLEST = 0.3;
/** How wide the place of a role-play (StageView.tsx) is over its lines. */
export const fitStage = ({ width, height, keyboard }: { width: number; height: number; keyboard: number }): number => Math.min(width, Math.round((height - keyboard) * STAGE_TALLEST * (STAGE_WIDTH / STAGE_HEIGHT)));

/** A start screen in a window shorter than this has a smaller picture and its last two buttons side by side, which leaves room for what it says. */
export const SHORT_WINDOW = 700;
