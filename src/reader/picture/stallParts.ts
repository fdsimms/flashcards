// What the stalls are made of (stalls.ts): each thing on one, what's handed over, and the stall around it. Drawn as parts.ts's
// are, each standing on (0,0), and by the same rule about who may draw. The owner picked them from a mock, 31 December 2026.
import { E, F, G, INK, L, P, R } from './ink';
import { HEIGHT, WIDTH, type Place } from './layout';
import { noodleBowl, PARTS } from './parts';
import { seller, SKIN, type SellerMood } from './people';
import type { Served } from './selling';
import { STALLS, WARES, type StallId, type StallPoint, type WareId } from './stalls';
import type { Color } from './things';

const at = (x: number, y: number, scale: number, body: string) => G(`translate(${x},${y}) scale(${scale})`, body);

const dish = (body: string) => E(0, -7, 44, 13, '#dfe9f2') + E(0, -10, 44, 13, '#fbfcfd') + body;
const plated = (id: 'shrimp' | 'lime', scale: number) => () => dish(at(0, -12, scale, PARTS[id]({})));
const hung = (color: Color) => () => PARTS.shirt({ color });
const crate = (id: 'mango' | 'banana' | 'lime') => () => P('M-46,-18 H46 L42,0 H-42Z', '#c98a4b') + [-22, 0, 22].map((x) => at(x, x ? -14 : -20, .62, PARTS[id]({}))).join('')
  + P('M-48,-20 H48 L44,0 H-44Z', '#dca35c') + L('M-45,-10 H45', '#a86d32');

function pepper(color: string, shade: string): string {
  const stem = 'M26,-28 C29,-34 32,-37 37,-38';
  return P('M-38,-10 C-22,0 14,2 28,-17 C33,-25 25,-34 17,-28 C5,-16 -16,-11 -38,-10Z', color) + F('M-30,-8.5 C-14,-2 14,-2 26,-17 C14,-8 -8,-7 -30,-8.5Z', shade) + L('M4,-16 C10,-19 15,-22 18,-26', '#ffd0c2', 2.6)
    + L(stem, INK, 7) + L(stem, '#5a9a3c', 3.8) + P('M15,-27 C17,-34 27,-36 32,-27 C29,-24 27,-25 25,-22 C22,-26 19,-26 15,-27Z', '#5a9a3c', 1.8);
}
const RED = ['#e0402f', '#b52b1f'] as const, GREEN = ['#4fa045', '#357a35'] as const;

const DRAWN: Record<WareId, () => string> = {
  pork: () => dish([[-20, -14, -8], [-7, -16, -4], [7, -16, 3], [20, -14, 8]].map(([x, y, turn]) => G(`translate(${x},${y}) rotate(${turn})`, P('M-10,0 C-12,-14 -6,-22 2,-21 C10,-20 12,-8 10,0Z', '#c9503c', 2.2) + P('M-7,-1 C-8,-11 -4,-17 1.5,-16.5 C7,-16 8,-7 7,-1Z', '#e9b39c', 1.4))).join('')),
  shrimp: plated('shrimp', .82),
  chili: () => dish(at(0, -12, .8, G('translate(-2,-6)', G('translate(4,-22) scale(.94)', pepper(...GREEN))) + pepper(...RED))),
  lime: plated('lime', .86),
  broth: () => P('M-36,-34 L-33,-2 Q-33,0 -30,0 H30 Q33,0 33,-2 L36,-34Z', '#c3cdd6') + F('M20,-1 H30 L34,-32 H24Z', '#9fadb9') + P('M-44,-28 h9 v7 h-7z M44,-28 h-9 v7 h7z', '#8fa0ad', 2) + E(0, -35, 36, 9, '#e4eaef') + E(0, -34.5, 30, 6.4, '#c9793a', 1.8) + L('M-26,-22 L-24,-8', '#fff', 3) + L('M10,-37 L26,-66', INK, 7) + L('M10,-37 L26,-66', '#8a5a2b', 4),
  water: () => P('M-13,-54 C-13,-62 -6,-64 -6,-70 H6 C6,-64 13,-62 13,-54 V-4 Q13,0 9,0 H-9 Q-13,0 -13,-4Z', '#cfeaf5') + F('M6,-58 C10,-57 11.5,-55 11.5,-52 V-2 H7Z', '#a4d3e6') + P('M-13,-42 H13 V-22 H-13Z', '#3a62b8', 2) + P('M-7,-78 H7 V-69 H-7Z', '#3a62b8', 2) + L('M-8,-54 V-46 M-8,-18 V-6', '#fff', 2.6),
  redShirt: hung('red'),
  blueShirt: hung('blue'),
  greenShirt: hung('green'),
  hat: () => PARTS.hat({}),
  shoes: () => PARTS.shoes({ color: 'white' }),
  bag: () => PARTS.bag({}),
  mangoes: crate('mango'),
  bananas: crate('banana'),
  limes: crate('lime'),
};

/** A bowl of noodles with chili on top or none: nothing else on it that could be taken for some. */
const bowl = ({ ware, option }: Served) => noodleBowl({ on: ware === 'shrimp' ? 'shrimp' : 'pork', plain: true })
  + (option ? G('translate(-12,-52) rotate(-8) scale(.56)', pepper(...RED)) + G('translate(-15,-41) rotate(6) scale(.46)', pepper(...GREEN)) : '');

function water({ option: ice }: Served): string {
  const cube = (where: string, size: number, fill: string) => G(where, P(`M${-size / 2},${-size / 2} h${size} v${size} h${-size}z`, fill, 1.8));
  return F('M-18.6,-46 L-15.4,-3 H15.4 L18.6,-46Z', '#a9dcf0')
    + (ice ? cube('translate(-7,-49) rotate(-14)', 14, '#ffffff') + cube('translate(8,-46) rotate(16)', 14, '#ffffff') + cube('translate(0,-30) rotate(6)', 13, '#eefaff') : '')
    + `<path d="M-20,-58 L-15.5,-4 Q-15,0 -11,0 L11,0 Q15,0 15.5,-4 L20,-58" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><ellipse cx="0" cy="-58" rx="20" ry="5.4" fill="none" stroke="${INK}" stroke-width="2.2"/>` + L('M-13,-38 L-11,-14', '#fff', 2.6);
}

/** Where what's handed over is put down, and how big its drawing is. */
const COUNTER = { bowl: { x: 186, y: 209, scale: .86, size: [96, 74] }, glass: { x: 256, y: 207, scale: .8, size: [42, 64] } } as const;
const handed = (s: Served) => (s.id === 'bowl' ? bowl(s) : water(s));

/** Something at a stall as it's drawn: where it is, how big, and what it looks like. */
export interface Stood {
  id: StallPoint;
  x: number;
  y: number;
  scale: number;
  size: readonly [number, number];
  draw: string;
}

/** Everything on a stall, with what's been handed over. */
export const standing = (stall: StallId, counter: readonly Served[]): Stood[] => [
  ...STALLS[stall].wares.map((id) => ware(id)),
  ...counter.map(served),
];
const ware = (id: WareId): Stood => { const { x, y, scale, size } = WARES[id]; return { id, x, y, scale, size, draw: DRAWN[id]() }; };
const served = (s: Served): Stood => ({ id: s.id, ...COUNTER[s.id], draw: handed(s) });

/** What each of them covers. */
export const covered = (stood: readonly Stood[]): Place<StallPoint>[] => stood.map(({ id, x, y, scale, size: [w, h] }) => ({ id, box: { x: x - (w * scale) / 2, y: y - h * scale, width: w * scale, height: h * scale } }));

/** One of them by itself on paper, filling a square. */
export function stoodAlone(seen: { ware: WareId; served?: Served }): string {
  const { size: [w, h], draw } = seen.served ? served(seen.served) : ware(seen.ware);
  const side = Math.max(w, h) + 12;
  return `<svg viewBox="${-side / 2} ${-h / 2 - side / 2} ${side} ${side}" xmlns="http://www.w3.org/2000/svg">${R(-side / 2, -h / 2 - side / 2, side, side, '#fffdf4')}${draw}</svg>`;
}

// ==== the stall around them ====

const COUNTER_TOP = 138;
const DAY = { wall: '#f3d3a6', back: '#e8bf8a', top: '#8ccabe', edge: '#5fa598', grain: '#a5d9cf', shelf: '#a9713d' };
const NIGHT = { wall: '#33263f', back: '#453357', top: '#2f6f6b', edge: '#1f4d4a', grain: '#3b807b', shelf: '#6b4a2e' };
/** The pot stands at the back of the counter, where the seller reaches it. */
const BEHIND: ReadonlySet<StallPoint> = new Set<StallPoint>(['broth']);
const drawn = (s: Stood) => at(s.x, s.y, s.scale, s.draw);

/** What a stall has behind the seller, besides what it sells. */
const BACKS: Record<StallId, (shelf: string) => string> = {
  noodles: (shelf) => P('M226,68 H336 V73 H226Z', shelf, 2) + [[250, 68], [286, 68], [286, 55]].map(([x, y]) => at(x!, y!, .34, PARTS.bowl({}))).join('') + at(320, 68, .4, PARTS.glass({})),
  clothes: () => L('M0,46 H340', INK, 6) + L('M0,46 H340', '#b9c5cf', 3),
  fruit: () => '',
};

/** The whole stall, back to front, but for its awning, which hangs over everything (`awning`). */
export function stallScene(stall: StallId, stood: readonly Stood[], mood: SellerMood, night: boolean): string {
  const c = night ? NIGHT : DAY, { seller: x } = STALLS[stall];
  const deep = [...stood].sort((a, b) => a.y - b.y), onCounter = (s: Stood) => s.y > COUNTER_TOP && !BEHIND.has(s.id);
  // Hands on the counter, but where there are clothes in front of them.
  const hands = stall === 'clothes' ? '' : E(x - 31.5, COUNTER_TOP - .5, 6.4, 4.4, SKIN, 2.2) + E(x + 31.5, COUNTER_TOP - .5, 6.4, 4.4, SKIN, 2.2);
  return R(0, 0, WIDTH, HEIGHT, c.wall) + R(0, 36, WIDTH, 100, c.back) + (night ? `<ellipse cx="150" cy="60" rx="104" ry="70" fill="#ffcf70" opacity=".13"/>` : '')
    + BACKS[stall](c.shelf) + deep.filter((s) => !onCounter(s)).map(drawn).join('')
    + at(x, COUNTER_TOP, .9, seller(mood)) + R(0, COUNTER_TOP, WIDTH, HEIGHT - COUNTER_TOP, c.top) + R(0, COUNTER_TOP - 3, WIDTH, 6, c.edge) + L('M8,178 H22 M214,170 H240 M140,200 H154', c.grain, 4) + hands
    + deep.filter(onCounter).map(drawn).join('');
}

export const awning = (stall: StallId): string => Array.from({ length: 9 }, (_, i) => P(`M${i * 40 - 10},-6 h40 V14 a20,11 0 0 1 -40,0Z`, STALLS[stall].awning[i % 2]!, 2)).join('');

/** Something just put down, to fall into place by itself. */
export const putDown = (stood: readonly Stood[]): string => stood.map(drawn).join('');
