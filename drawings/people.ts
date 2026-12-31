// People. A grown-up is the one in the pictures in practice (src/reader/picture/people.ts), and a child is drawn here.
import { E, F, G, INK, L, P } from '../src/reader/picture/ink';
import { standing } from '../src/reader/picture/people';
import type { Drawings } from './kit';

const SKIN = '#e6ae82', SHADE = '#cf9265', HAIR = '#3d2e35', LIGHT = '#5d4852';
type Who = 'girl' | 'boy' | 'child';
/** A child: a large head on a small body. `child` could be either, with one arm up to hold a hand. */
function kid(who: Who): string {
  const girl = who === 'girl', top = girl ? '#ef7fa4' : who === 'boy' ? '#4f9fd8' : '#f5c63c';
  const arm = (d: string, x: number, y: number) => L(d, INK, 10.4) + L(d, top, 6.2) + E(x, y, 4.6, 4.6, SKIN, 2.2);
  const shoes = P('M-17,-7 H-4 V-1 Q-4,1 -7,1 H-20 C-22,-4 -20,-7 -17,-7Z M17,-7 H4 V-1 Q4,1 7,1 H20 C22,-4 20,-7 17,-7Z', girl ? '#c23a5e' : '#e4574a', 2.2);
  const legs = P('M-14,-18 H-5 V-5 H-14Z M5,-18 H14 V-5 H5Z', who === 'child' ? '#4d6796' : SKIN, 2.2);
  const body = girl ? P('M-12,-52 C-20,-50 -19,-42 -18,-37 L-27,-13 C-12,-8 12,-8 27,-13 L18,-37 C19,-42 20,-50 12,-52Z', top) + F('M10,-51 C17,-49 17,-42 16.4,-37 L25,-13.6 L16,-11.6 C14,-26 12,-38 10,-51Z', '#d3618a') + L('M-17.6,-36 C-8,-33 8,-33 17.6,-36', '#fff', 3)
    : P('M-14,-52 C-22,-50 -21,-40 -19,-26 H19 C21,-40 22,-50 14,-52Z', top) + (who === 'boy' ? L('M-18.4,-41 H18.4 M-18,-33 H18', '#fdfaf2', 3.4) + P('M-19,-28 H19 L18,-12 H3 L0,-20 L-3,-12 H-18Z', '#5a6b8f') : P('M-13,-42 H13 V-28 H19 L18,-10 H3 L0,-18 L-3,-10 H-18 L-19,-28 H-13Z', '#4d6796') + E(-9.6, -40, 1.8, 1.8, '#ffd95c', 1) + E(9.6, -40, 1.8, 1.8, '#ffd95c', 1));
  const arms = arm('M-17,-46 C-25,-40 -28,-32 -27,-26', -27, -23) + (who === 'child' ? arm('M17,-46 C24,-52 28,-62 30,-74', 30.6, -78) : arm('M17,-46 C25,-40 28,-32 27,-26', 27, -23));
  const back = girl ? P('M-22,-16 C-38,-26 -50,-8 -42,8 C-37,15 -30,8 -30,0 C-29,-6 -26,-9 -22,-10Z M22,-16 C38,-26 50,-8 42,8 C37,15 30,8 30,0 C29,-6 26,-9 22,-10Z', HAIR, 2.2) + E(-27, -13, 4.2, 4.2, '#ef7fa4', 1.8) + E(27, -13, 4.2, 4.2, '#ef7fa4', 1.8) : '';
  const fringe = girl ? P('M-26,1 C-30,-22 -16,-31 0,-31 C16,-31 30,-22 26,1 C23,-4 21,-8 19,-12 C8,-8 -8,-8 -19,-12 C-21,-8 -23,-4 -26,1Z', HAIR, 2.2)
    : who === 'boy' ? P('M-26,0 C-30,-20 -20,-31 -5,-30 C-1,-36 8,-36 11,-31 C24,-30 30,-16 26,0 C23,-3 21,-8 20,-12 C12,-8 4,-11 0,-15 C-6,-10 -14,-9 -19,-12 C-21,-8 -23,-3 -26,0Z', HAIR, 2.2)
    : P('M-26,2 C-31,-20 -18,-31 0,-31 C18,-31 31,-20 26,2 C22,-2 21,-6 20,-11 C10,-9 2,-11 -4,-16 C-8,-11 -14,-8 -20,-8 C-21,-5 -23,-1 -26,2Z', '#7a4a2a', 2.2);
  const head = back + E(-24.5, 4, 4.8, 5.8, SKIN, 2.2) + E(24.5, 4, 4.8, 5.8, SKIN, 2.2) + P('M-24,-2 C-24,-24 24,-24 24,-2 C25,14 14,23 0,23 C-14,23 -25,14 -24,-2Z', SKIN) + F('M10,20 C19,15 23.4,7 22.8,-3 C19,7 12,15 1,19 C4,21.6 7,21.4 10,20Z', SHADE)
    + E(-16, 9, 4.4, 2.9, '#ef8f78', 0) + E(16, 9, 4.4, 2.9, '#ef8f78', 0) + E(-9.5, 1.5, 3.3, 4.3, INK, 0) + E(9.5, 1.5, 3.3, 4.3, INK, 0) + E(-8.4, -.2, 1.3, 1.5, '#fff', 0) + E(10.6, -.2, 1.3, 1.5, '#fff', 0) + L('M-13,-6.4 C-11.4,-7.6 -8.6,-7.6 -7,-6.6 M13,-6.4 C11.4,-7.6 8.6,-7.6 7,-6.6', INK, 1.8) + L('M-1.4,6.6 C0,7.8 1,7.6 1.6,6.8', SHADE, 2)
    + P('M-7,11.6 H7 C7,19 -7,19 -7,11.6Z', '#a13c3c', 1.8) + F('M-5.6,12.6 H5.6 L5,14.6 H-5Z', '#fff') + fringe + L('M-15,-21 C-10,-25 -4,-26 1,-25.6', who === 'child' ? '#a06a40' : LIGHT, 2.6);
  return legs + shoes + body + arms + G('translate(0,-76)', head);
}

const GRAY = '#b4ada0';
const pale = (d: string, fill: string): string => F(d, fill) + L(d, GRAY, 2);

export const PEOPLE: Drawings = {
  // The grown-up is only there to show how small the child is, so they're gray and have no face.
  child: () => pale('M16,-46 H46 V2 Q46,5 43,5 H34 L31,-26 L28,5 H19 Q16,5 16,2Z', '#e2dccf') + pale('M22,-82 C12,-80 11,-70 12,-60 L15,-40 H47 L50,-60 C51,-70 50,-80 40,-82Z', '#efebe2')
    + F('M18,-96 a13,13 0 1 0 26,0 a13,13 0 1 0 -26,0Z', '#efebe2') + L('M18,-96 a13,13 0 1 0 26,0 a13,13 0 1 0 -26,0Z', GRAY, 2) + L('M44,-74 C52,-64 53,-54 51,-44', GRAY, 11)
    + L('M44,-74 C52,-64 53,-54 51,-44', '#efebe2', 7) + L('M18,-74 C8,-66 2,-60 -2,-51', GRAY, 11) + L('M18,-74 C8,-66 2,-60 -2,-51', '#efebe2', 7)
    + G('translate(-25,4) scale(.7)', kid('child')),
  woman: () => G('translate(0,2) scale(.77)', standing('woman', 'smiling')),
  man: () => G('translate(0,2) scale(.77)', standing('man', 'smiling')),
  girl: () => G('translate(0,4)', kid('girl')),
  boy: () => G('translate(0,4)', kid('boy')),
};
