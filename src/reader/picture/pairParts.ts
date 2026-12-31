// The drawings of Which one did you say? (tonePairs.ts), drawn as the pictures' things are (parts.ts): each stands on 0,0.
// Each is one word's alone, so what's drawn says which of two words was heard.
import { E, F, G, INK, L, P, R } from './ink';
import { HEIGHT, WIDTH } from './layout';
import { PARTS, sitting } from './parts';
import { PAPER } from './room';
import type { PairWord } from './tonePairs';

const FUR = '#f2953c', STRIPE = '#33241a', CREAM = '#fff6e6';

const tigerFace = (): string => E(-15, -13, 7, 7, FUR, 2.2) + E(15, -13, 7, 7, FUR, 2.2) + E(-15, -12.5, 3.4, 3.4, '#f6b7a2', 0) + E(15, -12.5, 3.4, 3.4, '#f6b7a2', 0)
  + E(0, 0, 22, 18.5, FUR) + F('M-21,2 C-21,10 -14,17 0,17 C14,17 21,10 21,2 C17,2 15,6 11,5 C6,3 4,0 0,0 C-4,0 -6,3 -11,5 C-15,6 -17,2 -21,2Z', CREAM)
  + L('M0,-17.5 V-9 M-5.5,-16.5 L-4,-11 M5.5,-16.5 L4,-11 M-21,-4 L-14.5,-3 M21,-4 L14.5,-3 M-20.5,3 L-15,3.5 M20.5,3 L15,3.5', STRIPE, 2.8)
  + E(-8, -3, 2.8, 3.6, INK, 0) + E(8, -3, 2.8, 3.6, INK, 0) + E(-7.1, -4.4, 1, 1.2, '#fff', 0) + E(8.9, -4.4, 1, 1.2, '#fff', 0)
  + F('M-3.6,4 H3.6 L0,7.8Z', '#e0705e') + L('M0,7.8 C0,11 -5,11.5 -6.5,9 M0,7.8 C0,11 5,11.5 6.5,9', INK, 1.8);

function tiger(): string {
  const tail = 'M27,-6 C48,0 51,-23 40,-36';
  return G('translate(-9,0)', L(tail, INK, 12.4) + L(tail, FUR, 8) + L('M46.4,-14 L41,-12.5 M47.6,-23 L41.6,-24', STRIPE, 3) + L('M42,-32 L40,-36', STRIPE, 8)
    + sitting(FUR, CREAM, L('M12.8,-38 L10.6,-32 M20.4,-33.6 L17,-28.2', STRIPE, 3), L('M29.6,-19.4 L23.6,-17.4 M30.6,-11.6 L24.4,-11.2', STRIPE, 3), F('M-6,-36 C1,-36 4.4,-29 2.4,-23 C-1,-18.6 -9,-18.6 -12.6,-23 C-15,-29 -12,-36 -6,-36Z', CREAM))
    + L('M1,-13.6 H-3.6 M-19.4,-13.6 H-15', STRIPE, 2.6) + G('translate(-6,-51)', tigerFace()));
}

const rice = (): string => P('M-40,-41 C-38,-60 -24,-72 0,-73 C24,-72 38,-60 40,-41Z', '#fffefa')
  + L('M-24,-50 l5,-3 M-10,-60 l5,2 M4,-66 l5,-2 M14,-54 l5,2 M26,-48 l4,-3 M-2,-49 l5,-2 M-16,-64 l4,-2 M22,-60 l4,1', '#cfc7b2', 2.4)
  + PARTS.bowlFront({}) + P('M-17,-7 L-15,0 L15,0 L17,-7Z', '#e6ddca');

/** A pail of it, running over: white by itself is only paper. */
const white = (): string => L('M-24,-52 C-24,-84 24,-84 24,-52', INK, 5) + L('M-24,-52 C-24,-84 24,-84 24,-52', '#b9c5cf', 2)
  + P('M-27,-52 L-25,-3 Q-25,0 -21,0 H21 Q25,0 25,-3 L27,-52Z', '#9db4c4') + F('M12,-50 L11,-1.5 H21 Q24,-1.5 24,-4 L26,-50Z', '#7f99ab') + E(0, -52, 27, 8, '#ffffff')
  + P('M-25,-49 C-25,-44 -19,-43 -18,-37 V-22 C-18,-17 -10,-17 -10,-22 V-34 C-9,-39 -4,-39 -3,-34 V-29 C-3,-25 4,-25 4,-29 V-41 C8,-43 20,-44 25,-49 C15,-43 -15,-43 -25,-49Z', '#ffffff', 2.2);

const FIVE = 'M14,-62 H-9 L-12,-43 C-5,-48 15,-48 15,-31 C15,-13 -8,-12 -14,-22';
const five = (): string => P('M-30,-78 H30 Q36,-78 36,-72 V-6 Q36,0 30,0 H-30 Q-36,0 -36,-6 V-72 Q-36,-78 -30,-78Z', '#f5c63c') + L(FIVE, INK, 12.5) + L(FIVE, '#fffdf6', 7.2);

const magnifyingGlass = (): string => L('M14,-28 L36,-5', INK, 14.5) + L('M14,-28 L36,-5', '#b87a42', 9.5) + E(-6, -49, 29, 29, '#c9d5dd') + E(-6, -49, 21, 21, '#dff3fb', 2)
  + L('M-19,-52 C-18,-60 -12,-64 -5,-64', '#fff', 4);

/** Each word's drawing, and how much larger it's drawn, so they fill a square alike. */
const DRAWINGS: Record<PairWord, readonly [draw: () => string, scale: number]> = {
  tiger: [tiger, 1.22],
  shirt: [() => PARTS.shirt({ color: 'red' }), 1.1],
  white: [white, 1.08],
  rice: [rice, 1.05],
  look: [magnifyingGlass, 1.05],
  five: [five, 1.05],
};
export const drawingOfWord = (word: PairWord): string => { const [draw, scale] = DRAWINGS[word]; return G(`scale(${scale})`, draw()); };

/** A square with a drawing standing in it. The paper is one of its own, so the friend's drawing can fall onto it. */
const square = (body: string): string => `<svg viewBox="-60 -102 120 120" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
export const SQUARE = square(R(-60, -102, 120, 120, PAPER.wall));
export const wordAlone = (word: PairWord): string => square(drawingOfWord(word));
/** On the friend's paper before anything is drawn, and when it couldn't be told which word was said. */
export const PENCIL = square(G('translate(0,-42) rotate(42)', P('M-7,-30 H7 V16 L0,32 L-7,16Z', '#f5c63c') + P('M-7,16 L0,32 L7,16 C3,13 -3,13 -7,16Z', '#fbe3b8') + F('M-2.3,26.5 L0,32 L2.3,26.5Z', INK) + P('M-7,-30 V-36 Q-7,-40 -3,-40 H3 Q7,-40 7,-36 V-30Z', '#ef8f86') + L('M0,-28 V13', '#dfa51f', 2)));
const HOOK = 'M-13,-58 C-13,-80 14,-80 14,-60 C14,-47 0,-47 0,-33', DOT = 'M0,-18 V-17.9';
export const QUESTION = square(L(`${HOOK} ${DOT}`, INK, 12.5) + L(`${HOOK} ${DOT}`, '#f5c63c', 7.2));

/** Two words side by side, the shape of the other games' pictures, for its row in Situations. */
export const sideBySide = (a: PairWord, b: PairWord): string => `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">${R(0, 0, WIDTH, HEIGHT, PAPER.wall)}${
  L(`M${WIDTH / 2},24 V${HEIGHT - 24}`, '#d9cba8', 3)}${G(`translate(85,172) scale(1.45)`, drawingOfWord(a))}${G(`translate(255,172) scale(1.45)`, drawingOfWord(b))}</svg>`;
