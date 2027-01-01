// What the drawings for cards share. Each is written with ink.ts, as the pictures in practice are, and stands on 0,0 in a
// box 120 wide and high: x from -60 to 60, y from -112 to 8, less a few for its outline and the edge it gets on a dark card.
import { E, F, G, INK, L, P } from '../src/reader/picture/ink';

/** By name: the thing in English, in lowercase words joined by hyphens. A drawing is of exactly what its name says. */
export type Drawings = Readonly<Record<string, () => string>>;

const EDGE = 'M-56,-94 Q-56,-106 -44,-106 H44 Q56,-106 56,-94 V-6 Q56,6 44,6 H-44 Q-56,6 -56,-6Z';

/** A place, or a thing that needs one around it, fills its square: the sky or wall, and from `at` down the ground. A thing stands by itself. */
export const place = (sky: string, ground: string, at: number, body: string, line = true): string => F(EDGE, sky)
  + F(`M-56,${at} H56 V-6 Q56,6 44,6 H-44 Q-56,6 -56,-6Z`, ground) + (line ? L(`M-55,${at} H55`, INK, 1.6) : '') + body + L(EDGE, INK, 2.6);

export const steam = (xs: readonly number[], y: number, c = '#b9b2a6'): string => xs.map((x) => L(`M${x},${y} C${x - 6},${y - 6} ${x + 6},${y - 11} ${x},${y - 18}`, c, 3)).join('');

/** A star's path, `r` from its middle to a point. */
export const star = (x: number, y: number, r: number): string => `M${Array.from({ length: 10 }, (_, i) => {
  const a = (Math.PI / 5) * i - Math.PI / 2, q = i % 2 ? r * 0.45 : r;
  return `${(x + q * Math.cos(a)).toFixed(1)},${(y + q * Math.sin(a)).toFixed(1)}`;
}).join(' L')}Z`;

/** People's skin and its shade, and their hair. */
export const SKIN = '#e6ae82', SHADE = '#cf9265', HAIR = '#3d2e35', LIGHT = '#5d4852', BROWN = '#7a4a2a';

/** Paper and its shade, gold, wood and its shade, metal and its shade, glass, and a pine. */
export const CR = '#fffdf6', SH = '#ddd8ca', GOLD = '#fbc93a', W = '#c98a4b', WD = '#a86d38', M = '#cfd8e0', MD = '#a9b4bf', GL = '#9ad8f0', PINE = '#4a9440';

/** A tube, a handle or a limb: a thick line with an outline. */
export const both = (d: string, w: number, fill: string, edge = 4.6): string => L(d, INK, w + edge) + L(d, fill, w);
/** What isn't the thing itself, so it's clear which part the word is for. */
export const pale = (d: string, f = '#efebe2', w = 2.2): string => F(d, f) + L(d, '#b4ada0', w);
export const box = (x: number, y: number, w: number, h: number, c: string, lw = 2.2): string => P(`M${x},${y} h${w} v${h} h${-w}z`, c, lw);
export const rbox = (x: number, y: number, w: number, h: number, r: number, c: string, lw = 2.4): string => P(`M${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h - r} Q${x + w},${y + h} ${x + w - r},${y + h} H${x + r} Q${x},${y + h} ${x},${y + h - r} V${y + r} Q${x},${y} ${x + r},${y}Z`, c, lw);
/** What stands in a place: a small cloud, a pine and a bush. */
export const puff = (x: number, y: number, s = 1): string => G(`translate(${x},${y}) scale(${s})`, F('M-11,5 h22 a5.4,5.4 0 0 0 0,-10.8 a9,9 0 0 0 -16.4,-1.6 a6,6 0 0 0 -5.6,12.4z', '#fff'));
export const pine = (x: number, y: number, s: number, c = PINE): string => G(`translate(${x},${y}) scale(${s})`, P('M-3,-8 H3 V2 H-3Z', WD, 2.2)
    + P('M0,-44 L12,-26 H7 L16,-8 H-16 L-7,-26 H-12Z', c, 2.4));
export const bush = (x: number, y: number, r: number, c = PINE): string => E(x, y, r, r * .92, c, 2.2);
