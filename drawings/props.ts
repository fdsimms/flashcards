// What the drawings of verbs and adjectives put around the person: the marks that say what's going on, and things used in several.
import { E, F, G, INK, L, P } from '../src/reader/picture/ink';
import { pale } from './kit';
import { at, PAPER, RED, TEAL } from './person';

/** Blue: what's moving in a verb's picture, and which way. An adjective's marks are yellow or orange. */
export const MOVE = '#2f7fd0';
/** The fill and the line of something `faded`. */
const FADE = '#efebe2';
export const FADEL = '#b4ada0';

export const mv = (d: string, w = 4.6): string => L(d, MOVE, w);
/** A blue arrow along `d`, with its point drawn by `tip`. Its white edge keeps it clear of what it crosses. */
export const arrow = (d: string, tip: string, w = 5): string => L(d, PAPER, w + 4) + L(tip, PAPER, w + 4) + L(d, MOVE, w) + L(tip, MOVE, w);
/** A straight blue arrow. */
export const go = (x1: number, y1: number, x2: number, y2: number, w = 5, h = 9): string => { const a = Math.atan2(y2 - y1, x2 - x1), p = (t: number): string => `${(x2 - h * Math.cos(a + t)).toFixed(1)},${(y2 - h * Math.sin(a + t)).toFixed(1)}`; return arrow(`M${x1},${y1} L${x2},${y2}`, `M${p(.75)} L${x2},${y2} L${p(-.75)}`, w); };
/** The other one of two, only there to compare with: no color of its own, no shading. */
export const faded = (body: string): string => body.replace(/<(path|ellipse)[^>]*>/g, (tag) => {
  const line = /stroke="(#[0-9a-f]+)"/i.exec(tag)?.[1], open = /fill="none"/.test(tag);
  if (!line) return /fill="#2a1c0b"/.test(tag) ? tag : '';
  return open ? (line === INK || line === FADEL ? tag : tag.replace(line, FADE)) : tag.replace(/fill="#[0-9a-f]+"/i, `fill="${FADE}"`);
}).split(INK).join(FADEL);
/** A speech bubble, its tail at x,y. */
export const says = (x: number, y: number, w: number, h: number, body = '', left = true): string => { const s = left ? 1 : -1; return at(x, y, G(`scale(${s},1)`, P(`M4,-6 L0,4 L13,-3 H${w - 6} Q${w},-3 ${w},-9 V${-h + 3} Q${w},${-h - 3} ${w - 6},${-h - 3} H10 Q4,${-h - 3} 4,${-h + 3}Z`, PAPER, 2.2)) + G(`translate(${s * (w / 2 + 2)},${-h / 2 - 3})`, body)); };
export const heart = (x: number, y: number, s: number, c = RED, w = 2.2): string => P(`M${x},${y + s} C${x - 1.5 * s},${y} ${x - s},${y - .95 * s} ${x},${y - .3 * s} C${x + s},${y - .95 * s} ${x + 1.5 * s},${y} ${x},${y + s}Z`, c, w);
/** A note of music. */
export const note = (x: number, y: number, s = 1, c = MOVE): string => at(x, y, E(-4, 0, 4.6, 3.6, c, 0) + L('M-.4,-1 V-17 C3,-14 7,-14 7,-8', c, 3), s);
export const spark = (x: number, y: number, r = 7, c = '#fbc93a'): string => P(`M${x},${y - r} Q${x + r * .2},${y - r * .2} ${x + r},${y} Q${x + r * .2},${y + r * .2} ${x},${y + r} Q${x - r * .2},${y + r * .2} ${x - r},${y} Q${x - r * .2},${y - r * .2} ${x},${y - r}Z`, c, 1.8);
export const drop = (x: number, y: number, s = 1, c = '#6fb8ea'): string => at(x, y, P('M0,-8 C4,-2 5,1 5,3 A5,5 0 1 1 -5,3 C-5,1 -4,-2 0,-8Z', c, 1.8), s);
/** Wavy lines going up: blue for something cooking or sounding, another color for heat or a smell. */
export const waves = (xs: readonly number[], y: number, c = MOVE): string => xs.map((x) => L(`M${x},${y} c-5,-5 5,-9 0,-14 c-5,-5 5,-9 0,-14`, c, 4)).join('');
export const steamy = (x: number, y: number, c = '#e8703a'): string => waves([x], y, c);
export const flake = (x: number, y: number, s = 1): string => { const d = [0, 60, 120].map((a) => { const r = (a * Math.PI) / 180, X = (9 * Math.cos(r) * s).toFixed(1), Y = (9 * Math.sin(r) * s).toFixed(1); return `M${(x + +X).toFixed(1)},${(y + +Y).toFixed(1)} L${(x - +X).toFixed(1)},${(y - +Y).toFixed(1)}`; }).join(' '); return L(d, INK, 5.4 * s) + L(d, '#8fd0f2', 2.6 * s); };
/** A splash of paint. */
export const splash = (c: string, shine: string): string => P('M-6,-98 C8,-104 14,-88 26,-90 C40,-92 46,-76 38,-66 C34,-58 52,-54 50,-40 C48,-26 32,-32 26,-24 C20,-16 24,0 8,0 C-4,0 -4,-14 -14,-16 C-26,-18 -36,-4 -46,-14 C-54,-24 -38,-34 -38,-44 C-38,-54 -54,-58 -50,-72 C-46,-86 -30,-76 -22,-80 C-14,-84 -16,-94 -6,-98Z', c, 2.6) + E(46, -96, 6, 6, c, 2.4) + E(-48, -96, 4.4, 4.4, c, 2.2) + E(50, -8, 5, 5, c, 2.2) + L('M-30,-64 C-28,-69 -22,-70 -18,-72', shine, 5) + E(-34, -54, 2.6, 2.6, shine, 0);
export const bubble = (x: number, y: number, r: number): string => E(x, y, r, r, '#d9f0fb', 1.8) + L(`M${x - r * .5},${y - r * .1} A${r * .5},${r * .5} 0 0 1 ${x},${y - r * .5}`, '#fff', 1.8);
export const ground = (y = 1): string => L(`M-54,${y} H54`, FADEL, 2.4);
export const stool = (x = 0): string => at(x, 0, pale('M-14,-30 L-17,2 M14,-30 L17,2', '#efebe2', 4) + pale('M-18,-36 H18 V-29 H-18Z'));
export const chair = (x = 0): string => at(x, 0, pale('M-16,-34 V2 M14,-34 V2 M-16,-36 V-76', '#efebe2', 4.6) + pale('M-20,-38 H18 V-31 H-20Z'));
/** A table's top at y, from x1 to x2, standing on the ground. */
export const table = (x1: number, x2: number, y = -40): string => pale(`M${x1 + 6},${y + 4} V2 M${x2 - 6},${y + 4} V2`, '#efebe2', 4.6) + pale(`M${x1},${y} H${x2} V${y + 7} H${x1}Z`);
export const plate = (x: number, y: number, body = ''): string => at(x, y, E(0, 0, 24, 6, '#fff', 2.2) + body);
export const apple = (x: number, y: number, s = 1): string => at(x, y, P('M0,-8 C6,-13 13,-8 11,0 C9,7 4,9 0,7.4 C-4,9 -9,7 -11,0 C-13,-8 -6,-13 0,-8Z', RED, 2.2) + L('M0,-8 C0,-12 1,-14 3,-16', INK, 2.2) + P('M3,-12 C6,-17 11,-16 11,-16 C10,-11 6,-10 3,-12Z', '#5fae4e', 1.6), s);
export const bag = (x: number, y: number, s = 1, c = '#fbc93a'): string => at(x, y, L('M-7,-22 C-7,-34 7,-34 7,-22', INK, 2.8) + P('M-13,-24 H13 L15,0 H-15Z', c) + E(0, -12, 4, 4, '#fff', 0), s);
/** A banknote, around its own middle. */
export const bill = (x: number, y: number, r = 0): string => at(x, y, P('M-15,-8 H15 V8 H-15Z', '#8fcf8a', 2) + E(0, 0, 4.4, 4.4, '#d7f0d2', 1.6), 1, r);
export const coin = (x: number, y: number, r = 9): string => E(x, y, r, r, '#fbc93a') + E(x, y, r * .55, r * .55, '#f7dd85', 0);
export const gift = (x: number, y: number, s = 1): string => at(x, y, P('M-13,-18 H13 V0 H-13Z', TEAL) + P('M-15,-24 H15 V-16 H-15Z', TEAL) + F('M-3.4,-23 h6.8 v22 h-6.8z', '#fbc93a') + P('M0,-24 C-12,-24 -12,-36 0,-26 C12,-36 12,-24 0,-24Z', '#fbc93a', 2), s);
export const flame = (x: number, y: number, s = 1): string => at(x, y, P('M0,0 C-9,0 -10,-8 -6,-13 C-5,-10 -3,-10 -2,-12 C-3,-17 0,-20 3,-22 C2,-16 9,-13 8,-6 C8,-2 5,0 0,0Z', '#f5822c', 2) + F('M0,-1.6 C-4,-1.6 -5,-6 -2,-9 C0,-7 1,-8 2,-10 C5,-7 5,-1.6 0,-1.6Z', '#fbc93a'), s);
/** A thermometer standing at x, its red up to `level`. */
export const glass = (x: number, level: number, c: string): string => { const t = -92, b = -16; return G(`translate(${x},0)`, P(`M-9,${t} C-9,-104 9,-104 9,${t} V${b - 13} C17,${b - 8} 17,3 0,3 C-17,3 -17,${b - 8} -9,${b - 13}Z`, PAPER) + E(0, b + 3, 9.4, 9.4, c, 0) + L(`M0,${b} V${level}`, c, 8) + L('M9,-86 h-5 M9,-74 h-5 M9,-62 h-5 M9,-50 h-5', INK, 2)); };
