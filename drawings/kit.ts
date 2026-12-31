// What the drawings for cards share. Each is written with ink.ts, as the pictures in practice are, and stands on 0,0 in a
// box 120 wide and high: x from -60 to 60, y from -112 to 8, less a few for its outline and the edge it gets on a dark card.
import { F, INK, L } from '../src/reader/picture/ink';

/** By name: the thing in English, in lowercase words joined by hyphens. A drawing is of exactly what its name says. */
export type Drawings = Readonly<Record<string, () => string>>;

const EDGE = 'M-56,-94 Q-56,-106 -44,-106 H44 Q56,-106 56,-94 V-6 Q56,6 44,6 H-44 Q-56,6 -56,-6Z';

/** A place, or a thing that needs one around it, fills its square: the sky or wall, and from `at` down the ground. A thing stands by itself. */
export const place = (sky: string, ground: string, at: number, body: string, line = true): string => F(EDGE, sky)
  + F(`M-56,${at} H56 V-6 Q56,6 44,6 H-44 Q-56,6 -56,-6Z`, ground) + (line ? L(`M-55,${at} H55`, INK, 1.6) : '') + body + L(EDGE, INK, 2.6);

export const steam = (xs: readonly number[], y: number): string => xs.map((x) => L(`M${x},${y} C${x - 6},${y - 6} ${x + 6},${y - 11} ${x},${y - 18}`, '#b9b2a6', 3)).join('');

/** A star's path, `r` from its middle to a point. */
export const star = (x: number, y: number, r: number): string => `M${Array.from({ length: 10 }, (_, i) => {
  const a = (Math.PI / 5) * i - Math.PI / 2, q = i % 2 ? r * 0.45 : r;
  return `${(x + q * Math.cos(a)).toFixed(1)},${(y + q * Math.sin(a)).toFixed(1)}`;
}).join(' L')}Z`;
