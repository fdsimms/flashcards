// Hands big enough to see. One outline goes round the hand and its arm, the heel is most of it, and the fingers are short, with
// the lines between them in a darker skin and not in ink, which made sausages of them. Their middle is at 0,0, about 32 across,
// with the arm going off to `x`,`y` in a sleeve (`cuff`, or null for a bare arm). `turn` turns the hand and not the arm.
import { G, INK, L } from '../src/reader/picture/ink';
import { both, SKIN } from './kit';
import { RED } from './person';

/** A stroke and how wide it is: a hand is built from these. */
type Part = readonly [string, number];
const EDGE = 4.6;
/** The lines on a hand, and a muscle's. */
export const FOLD = '#b9774c';
const fold = (d: string, w = 2): string => L(d, FOLD, w);
/** A finger or thumb lying over the rest of the hand: folds round it, then its skin. */
const over = (d: string, w: number): string => L(d, FOLD, w + 3.6) + L(d, SKIN, w);
const joined = (hand: readonly Part[], on: string, x: number, y: number, turn: number, cuff: string | null, from: number, w: number): string => {
  const d = Math.hypot(x, y), arm = `M0,4 L${x},${y}`, way = (body: string): string => (turn ? G(`rotate(${turn})`, body) : body);
  return way(hand.map(([p, n]) => L(p, INK, n + EDGE)).join('')) + L(arm, INK, w + EDGE) + way(hand.map(([p, n]) => L(p, SKIN, n)).join('')) + L(arm, SKIN, w) + way(on)
    + (cuff && d > from ? both(`M${((x / d) * from).toFixed(1)},${((y / d) * from).toFixed(1)} L${x},${y}`, w + 5, cuff) : '');
};

/** A fist, its fingers folded at the top and its thumb across them from the right. What it holds runs across it, and is drawn first. */
export const fist = (x: number, y: number, turn = 0, cuff: string | null = RED, w = 15): string => joined([['M-1.5,6 H2', 26], ['M-11,-6 V4 M-4,-9 V4 M3,-9.4 V0 M9.8,-7 V0', 7]],
  fold('M-7.5,-7 V4 M-.5,-9 V4 M6.4,-8 V-4 M-14,5 C-13.4,8.6 -8.4,8.6 -7.5,5 C-6.6,8.8 -1.4,8.8 -.5,5') + over('M11,0 H3.4', 6) + L('M10,1 L11,4', SKIN, 6.4) + fold('M4,5.4 C0,7 -1,10 -1,13'), x, y, turn, cuff, 27, w);

/** Two fingers up, for counting. */
export const twoUp = (x: number, y: number, turn = 0, cuff: string | null = RED, w = 15): string => joined([['M-1.5,6 H2', 26], ['M-11,-3 V4 M-4.6,-4 V4', 7], ['M1.6,0 L-2.6,-25 M9,0 L14,-23.6', 7.4]],
  fold('M-7.7,-3 V3 M5.4,-8 L5.6,-2') + over('M9,3.4 H-6', 6.2) + L('M9,4 L10.6,6', SKIN, 6.4) + fold('M0,9 C-3,11 -3.4,13.6 -3.4,16'), x, y, turn, cuff, 27, w);

/** An open hand, its fingers up and its thumb out to the left. */
export const open = (x: number, y: number, turn = 0, cuff: string | null = RED, w = 15): string => joined([['M-.6,5 H1.4', 25], ['M-9.4,0 L-10.6,-14.6 M-3,0 L-3.6,-20 M3.6,0 L3.9,-19.4 M10,0 L11,-13.6', 6.8], ['M-7,9 C-13,8 -18,3 -20,-3', 7]],
  fold('M-6.4,-7 L-7,-13 M.2,-7 V-14 M6.9,-7 L7.5,-12 M-5,15.4 C-5.4,8 -1,3.4 7,2.6'), x, y, turn, cuff, 27, w);

/** A hand from its back, its fingers down: pressing on something, or scratching it. */
export const press = (x: number, y: number, turn = 0, cuff: string | null = RED, w = 15): string => joined([['M-1,-4 H1', 24], ['M-9.6,0 L-11,10.6 M-3.2,0 L-3.7,15 M3.4,0 L3.8,15 M9.8,0 L11,10', 6.8]],
  fold('M-6.6,4 L-7.3,9.4 M0,4 V10.4 M6.8,4 L7.5,9.4'), x, y, turn, cuff, 27, w);

/** A hand pointing to the left, its thumb up and its other fingers folded. */
export const point = (x: number, y: number, turn = 0, cuff: string | null = RED, w = 15): string => joined([['M3,1 V4', 25], ['M0,-7 H-24', 7], ['M4,-8 C-1,-9 -5,-13 -8,-16', 6.6], ['M0,.4 H-8 M0,7 H-7.4 M1,13 H-4', 6.4]],
  fold('M-11,-3.4 H1 M-8,3.7 H-1 M-7,10.2 H-1'), x, y, turn, cuff, 27, w);

/**
 * A hand from the lower right, holding something thin between its finger and thumb at 0,0. `held` lies over the hand, going up
 * to the right, and only the thumb is over it: behind the hand, it's a lump with a stick coming out.
 */
export const pinch = (held: string, x = 48, y = 38): string => joined([['M22,7 L30,15', 25], ['M21,-3 C15,-10 8,-12 3,-7 L-6,4', 7.4], ['M10,-3 L16,0', 9], ['M18,18 L5,17', 7], ['M24,26 L14,25.6', 6.6]],
  fold('M7,21.2 L20,22.4 M8,-3.4 C12,-3.8 15,-2 17,1'), x, y, 0, null, 42, 15) + both(`M${x - 6},${y - 5} L${x},${y}`, 20, RED) + held + over('M19,11 C13,6.6 6,7 -.6,8.4', 7) + L('M19,11 L26,14', SKIN, 10);
