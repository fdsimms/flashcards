// A picture as SVG (layout.ts says where each thing goes): the learner's, in a painted room, or the friend's, on a sheet of
// paper. Colors are a drawing's, so they aren't the theme's; `night` is the app in dark mode, where it's evening in the room.
import { G, INK, L, R } from './ink';
import { boxOf, boxOfPick, FLOOR, HEIGHT, layOut, WIDTH, wornBox, type Box, type Spot } from './layout';
import { PARTS } from './parts';
import type { Placed } from './picture';
import { isGround, THINGS, type Color, type Garment, type PartId, type ThingId } from './things';

const ROOM = { wall: '#c5ddd3', stripe: '#b8d3c8', base: '#fdf6e6', floor: '#e0a766', plank: '#cd9250' };
const EVENING = { wall: '#31485a', stripe: '#395268', base: '#d8c9a8', floor: '#7a5232', plank: '#6a4528' };
export const PAPER = { wall: '#fffdf4', floor: '#f6eedb' };
/** A ring around something, and the count of them beside the picture. */
export const RING = '#e0402f';

const horizon = `<path d="M0,${FLOOR} H${WIDTH}" stroke="${INK}" stroke-width="1.8" opacity=".55"/>`;
const PLANKS = 'M0,176 H340 M0,198 H340 M84,155 V175 M250,155 V175 M150,177 V197 M40,199 V214 M230,199 V214';

const wallOf = (wall: string, stripe: string, base: string) =>
  R(0, 0, WIDTH, FLOOR, wall) + Array.from({ length: 12 }, (_, i) => R(i * 30 + 8, 0, 8, FLOOR - 8, stripe)).join('') + R(0, FLOOR - 8, WIDTH, 8, base);
const floorOf = (floor: string, plank: string) => R(0, FLOOR, WIDTH, HEIGHT - FLOOR, floor) + L(PLANKS, plank, 2);
const painted = ({ wall, stripe, base, floor, plank }: typeof ROOM): string => wallOf(wall, stripe, base) + floorOf(floor, plank) + horizon;

const sheet = R(0, 0, WIDTH, HEIGHT, PAPER.wall) + R(0, FLOOR, WIDTH, HEIGHT - FLOOR, PAPER.floor) + horizon;

/** A wall and its stripe, and a floor and its boards, in each color. */
const WALLS: Record<Color, readonly [string, string]> = {
  red: ['#d3695c', '#c95c4f'], orange: ['#f3b277', '#eda769'], yellow: ['#f7dc86', '#f2d273'], green: ['#a5cfa1', '#98c593'], blue: ['#9cb9e8', '#8eade0'], purple: ['#b9a1dd', '#ae94d5'],
  pink: ['#f8c6d7', '#f4b8cd'], brown: ['#b78d69', '#ad815c'], black: ['#55515e', '#4b4754'], gray: ['#c4c8ce', '#b9bec5'], white: ['#fbf8f0', '#f2ede1'],
};
const FLOORS: Record<Color, readonly [string, string]> = {
  red: ['#b9503f', '#a34334'], orange: ['#e08c43', '#ca7833'], yellow: ['#e5bd4d', '#d0a738'], green: ['#6fa873', '#5d9562'], blue: ['#6a8bcb', '#5877b8'], purple: ['#8f72bd', '#7d60ab'],
  pink: ['#e39ab3', '#d386a1'], brown: ['#a8744a', '#925f38'], black: ['#4a4650', '#39363f'], gray: ['#9da2aa', '#888d96'], white: ['#efe9dc', '#ddd5c3'],
};
/** In the evening, as far toward the dark as still shows which color it is. */
const DUSK = .2, DARK = [26, 30, 52] as const;
const inEvening = (hex: string) => `#${DARK.map((d, i) => Math.round(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) * (1 - DUSK) + d * DUSK).toString(16).padStart(2, '0')).join('')}`;
const lit = (night: boolean) => (hex: string) => (night ? inEvening(hex) : hex);

/** The color of a wall or a floor as it's drawn: white when nobody gave one. */
const groundColor = (spots: readonly Placed[], id: 'wall' | 'floor'): Color | undefined => { const g = spots.find((s) => s.thing === id); return g && (g.color ?? 'white'); };

/**
 * The room with nothing in it. `mine` is the learner's picture's: in the colors of its own wall and floor, or those every picture
 * had before they were something to say. The friend's is paper, until they're told (`paintedOn`).
 */
export function backdrop(spots: readonly Placed[], mine: boolean, night: boolean): string {
  const wall = groundColor(spots, 'wall'), floor = groundColor(spots, 'floor');
  if (!mine) return svg(sheet);
  if (!wall || !floor) return svg(painted(night ? EVENING : ROOM));
  const at = lit(night), [w, stripe] = WALLS[wall].map(at) as [string, string], [f, plank] = FLOORS[floor].map(at) as [string, string];
  return svg(painted({ wall: w, stripe, base: at(ROOM.base), floor: f, plank }));
}

/** What the friend has painted of the room: each part a layer of its own, so a new one can come up by itself. */
export function paintedOn(spots: readonly Placed[], night: boolean): { id: 'wall' | 'floor'; color: Color; svg: string }[] {
  const at = lit(night);
  return (['wall', 'floor'] as const).flatMap((id) => {
    const color = groundColor(spots, id);
    if (!color) return [];
    const [main, line] = (id === 'wall' ? WALLS : FLOORS)[color].map(at) as [string, string];
    return [{ id, color, svg: svg((id === 'wall' ? wallOf(main, line, at(ROOM.base)) : floorOf(main, line)) + horizon) }];
  });
}

/** What's drawn before and after what's in a thing. */
const HALVES: Partial<Record<ThingId, readonly [PartId, PartId]>> = { basket: ['basketBack', 'basketFront'], bowl: ['bowl', 'bowlFront'], box: ['boxBack', 'boxFront'] };

/** The color a thing is painted: none for one it has anyway, so "yellow bananas" are the same bananas. A door is white until a color is said, or it would be taken for a blue one. */
const paint = ({ thing, color }: Placed): Color | undefined => (color && !THINGS[thing].usual?.includes(color) ? color : thing === 'door' ? 'white' : undefined);
const drawn = (part: PartId, s: Spot, night: boolean) => G(`translate(${round(s.x)},${round(s.y)}) scale(${s.scale})`, PARTS[part]({ state: s.state, color: paint(s), wear: s.wear, night }));
const round = (n: number) => Math.round(n * 10) / 10;

/** The things in `spots`, back to front, with a bowl's near side over what's in it. The room itself isn't one of them (`backdrop`). */
export function thingsIn(all: readonly Spot[], night: boolean): string {
  const spots = all.filter((s) => !isGround(s.thing));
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
export function layersOf(all: readonly Spot[], fresh: ReadonlySet<ThingId>, night: boolean): { fresh: boolean; svg: string }[] {
  const spots = all.filter((s) => !isGround(s.thing));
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
    // An oval around a whole wall would cut across everything on it.
    if (isGround(s.thing)) return `<rect x="${RING_WIDTH}" y="${round(b.y + RING_WIDTH)}" width="${WIDTH - 2 * RING_WIDTH}" height="${round(b.height - 2 * RING_WIDTH)}" rx="12" fill="none" stroke="${RING}" stroke-width="${RING_WIDTH}"/>`;
    const span = (from: number, size: number, grow: number, end: number) => {
      const lo = Math.max(RING_WIDTH, from + size / 2 - size * grow - 6), hi = Math.min(end - RING_WIDTH, from + size / 2 + size * grow + 6);
      return [round((lo + hi) / 2), round((hi - lo) / 2)] as const;
    };
    const [cx, rx] = span(b.x, b.width, .62, WIDTH), [cy, ry] = span(b.y, b.height, .58, HEIGHT);
    return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${RING}" stroke-width="${RING_WIDTH}"/>`;
  }).join('');
}

/** An outline around the thing picked, dark with white on both sides so it shows on anything, day or night. */
export function outlineOn(spots: readonly Spot[], id: string): string {
  const box = boxOfPick(spots, id);
  return box ? outlineAround(box) : '';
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

/** How much of a wall or a floor stands for it, and where that is. */
const PATCH = { wall: [20, 30, 110], floor: [70, FLOOR + 2, HEIGHT - FLOOR - 4] } as const;

/** One thing by itself on paper, as it looks in the picture it's in, filling a square. `held`: what's in or on it, when that goes with it. `worn`: only that much of somebody. */
export function alone({ place: _p, of: _o, ...thing }: Placed, night: boolean, held: readonly Placed[] = [], worn?: Garment): string {
  if (isGround(thing.thing)) {
    const [x, y, side] = PATCH[thing.thing];
    return paintedOn([{ ...thing }], night)[0]!.svg.replace(/viewBox="[^"]*"/, `viewBox="${x} ${y} ${side} ${side}"`);
  }
  const spots = layOut([thing, ...held]), b = worn ? wornBox(spots[0]!, worn) : around(spots.map(boxOf));
  const side = round(Math.max(b.width, b.height) * (worn ? 1.3 : 1.16)), x = round(b.x + b.width / 2 - side / 2), y = round(b.y + b.height / 2 - side / 2);
  return `<svg viewBox="${x} ${y} ${side} ${side}" xmlns="http://www.w3.org/2000/svg">${R(x, y, side, side, PAPER.wall)}${thingsIn(spots, night)}</svg>`;
}

function around(boxes: readonly Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
  return { x, y, width: Math.max(...boxes.map((b) => b.x + b.width)) - x, height: Math.max(...boxes.map((b) => b.y + b.height)) - y };
}

/** `body` as a whole drawing. Everything a picture is made of is laid over the room, so a part of it can move by itself. */
export const svg = (body: string): string => `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
