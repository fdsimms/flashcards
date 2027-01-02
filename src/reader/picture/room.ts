// A picture as SVG (layout.ts says where each thing goes): the learner's, in a painted room, or the friend's, on a sheet of
// paper. Colors are a drawing's, so they aren't the theme's; `night` is the app in dark mode, where it's evening in the room.
import { G, INK, L, R } from './ink';
import { boxOf, FLOOR, HEIGHT, layOut, WIDTH, type Box, type Spot } from './layout';
import { PARTS } from './parts';
import type { Placed } from './picture';
import { THINGS, type Color, type PartId, type ThingId } from './things';

const ROOM = { wall: '#c5ddd3', stripe: '#b8d3c8', base: '#fdf6e6', floor: '#e0a766', plank: '#cd9250' };
const EVENING = { wall: '#31485a', stripe: '#395268', base: '#d8c9a8', floor: '#7a5232', plank: '#6a4528' };
export const PAPER = { wall: '#fffdf4', floor: '#f6eedb' };
/** A ring around something, and the count of them beside the picture. */
export const RING = '#e0402f';

const horizon = `<path d="M0,${FLOOR} H${WIDTH}" stroke="${INK}" stroke-width="1.8" opacity=".55"/>`;
const PLANKS = 'M0,176 H340 M0,198 H340 M84,155 V175 M250,155 V175 M150,177 V197 M40,199 V214 M230,199 V214';

function painted({ wall, stripe, base, floor, plank }: typeof ROOM): string {
  const stripes = Array.from({ length: 12 }, (_, i) => R(i * 30 + 8, 0, 8, FLOOR - 8, stripe)).join('');
  return R(0, 0, WIDTH, HEIGHT, wall) + stripes + R(0, FLOOR - 8, WIDTH, 8, base) + R(0, FLOOR, WIDTH, HEIGHT - FLOOR, floor) + L(PLANKS, plank, 2) + horizon;
}

const sheet = R(0, 0, WIDTH, HEIGHT, PAPER.wall) + R(0, FLOOR, WIDTH, HEIGHT - FLOOR, PAPER.floor) + horizon;

/** The room with nothing in it: `mine` is the learner's picture's. */
export const backdrop = (mine: boolean, night: boolean): string => svg(!mine ? sheet : painted(night ? EVENING : ROOM));

/** What's drawn before and after what's in a thing. */
const HALVES: Partial<Record<ThingId, readonly [PartId, PartId]>> = { basket: ['basketBack', 'basketFront'], bowl: ['bowl', 'bowlFront'] };

/** The color a thing is painted: none for one it has anyway, so "yellow bananas" are the same bananas. A door is white until a color is said, or it would be taken for a blue one. */
const paint = ({ thing, color }: Placed): Color | undefined => (color && !THINGS[thing].usual?.includes(color) ? color : thing === 'door' ? 'white' : undefined);
const drawn = (part: PartId, s: Spot, night: boolean) => G(`translate(${round(s.x)},${round(s.y)}) scale(${s.scale})`, PARTS[part]({ state: s.state, color: paint(s), night }));
const round = (n: number) => Math.round(n * 10) / 10;

/** The things in `spots`, back to front, with a bowl's near side over what's in it. */
export function thingsIn(spots: readonly Spot[], night: boolean): string {
  let out = '';
  const open: { s: Spot; front: PartId }[] = [];
  for (const s of spots) {
    while (open.length && s.of !== open[open.length - 1]!.s.thing) { const o = open.pop()!; out += drawn(o.front, o.s, night); }
    const halves = HALVES[s.thing];
    out += drawn(halves ? halves[0] : s.thing as PartId, s, night);
    if (halves) open.push({ s, front: halves[1] });
  }
  while (open.length) { const o = open.pop()!; out += drawn(o.front, o.s, night); }
  return out;
}

/**
 * The things as layers to lay over each other, so the ones in `fresh` can be dropped in by themselves: each run of them
 * is one layer, and so is what's between.
 */
export function layersOf(spots: readonly Spot[], fresh: ReadonlySet<ThingId>, night: boolean): { fresh: boolean; svg: string }[] {
  // What's in a bowl is between its two halves, so the bowl goes with it.
  const moves = (s: Spot) => fresh.has(s.thing) || (!!HALVES[s.thing] && spots.some((x) => x.of === s.thing && fresh.has(x.thing))) || (!!s.of && !!HALVES[s.of] && fresh.has(s.of));
  const runs: { fresh: boolean; spots: Spot[] }[] = [];
  for (const s of spots) {
    const last = runs[runs.length - 1];
    if (last && last.fresh === moves(s)) last.spots.push(s);
    else runs.push({ fresh: moves(s), spots: [s] });
  }
  return runs.map((r) => ({ fresh: r.fresh, svg: svg(thingsIn(r.spots, night)) }));
}

const RING_WIDTH = 4.5;

/** A ring around each of `ids` that's in the picture, kept whole at its edges. */
export function ringsOn(spots: readonly Spot[], ids: ReadonlySet<ThingId>): string {
  return spots.filter((s) => ids.has(s.thing)).map((s) => {
    const b = boxOf(s);
    const span = (from: number, size: number, grow: number, end: number) => {
      const lo = Math.max(RING_WIDTH, from + size / 2 - size * grow - 6), hi = Math.min(end - RING_WIDTH, from + size / 2 + size * grow + 6);
      return [round((lo + hi) / 2), round((hi - lo) / 2)] as const;
    };
    const [cx, rx] = span(b.x, b.width, .62, WIDTH), [cy, ry] = span(b.y, b.height, .58, HEIGHT);
    return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${RING}" stroke-width="${RING_WIDTH}"/>`;
  }).join('');
}

/** An outline around the thing picked, dark with white on both sides so it shows on anything, day or night. */
export function outlineOn(spots: readonly Spot[], id: ThingId): string {
  const s = spots.find((x) => x.thing === id);
  return s ? outlineAround(boxOf(s)) : '';
}

/** The same around whatever takes up a box. */
export function outlineAround(b: Box): string {
  const span = (from: number, size: number, end: number) => {
    const lo = Math.max(4, from - 7), hi = Math.min(end - 4, from + size + 7);
    return [round(lo), round(hi - lo)] as const;
  };
  const [x, width] = span(b.x, b.width, WIDTH), [y, height] = span(b.y, b.height, HEIGHT);
  const line = (color: string, w: number) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="12" fill="none" stroke="${color}" stroke-width="${w}"/>`;
  return line('#ffffff', 7) + line(INK, 3);
}

/** One thing by itself on paper, as it looks in the picture it's in, filling a square. `held`: what's in or on it, when that goes with it. */
export function alone({ place: _p, of: _o, ...thing }: Placed, night: boolean, held: readonly Placed[] = []): string {
  const spots = layOut([thing, ...held]), b = around(spots.map(boxOf));
  const side = round(Math.max(b.width, b.height) * 1.16), x = round(b.x + b.width / 2 - side / 2), y = round(b.y + b.height / 2 - side / 2);
  return `<svg viewBox="${x} ${y} ${side} ${side}" xmlns="http://www.w3.org/2000/svg">${R(x, y, side, side, PAPER.wall)}${thingsIn(spots, night)}</svg>`;
}

function around(boxes: readonly Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
  return { x, y, width: Math.max(...boxes.map((b) => b.x + b.width)) - x, height: Math.max(...boxes.map((b) => b.y + b.height)) - y };
}

/** `body` as a whole drawing. Everything a picture is made of is laid over the room, so a part of it can move by itself. */
export const svg = (body: string): string => `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
