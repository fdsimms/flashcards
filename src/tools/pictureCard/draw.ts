import { cutOut, drawingShapes, PAPER_EDGE } from '../../core/noteIcon';
import { F, G, INK, L, R } from '../../reader/picture/ink';
import { PARTS } from '../../reader/picture/parts';
import type { PartId } from '../../reader/picture/things';
import { drawingOf, isPlace, PLACES, RELATIONS, sizeOf, THINGS, type PlaceId, type Relation, type SeenId, type Stage, type ThingId } from './cast';
import { HEIGHT, WIDTH, type PictureQuestion, type Standing } from './deal';

/**
 * A Picture card's picture as SVG (deal.ts says what's in it), and where in it each thing is, for a tap, a ring and
 * something dropped. Colors are the drawings' own, so they aren't the theme's; `night` is the app in dark mode. Pure, tested.
 */

/** Where the ground is under a place, and a step in front of it, where things stand by themselves. */
const BACK = 224;
const FRONT = 242;
const SKIRTING = 166;
const FLOOR = 175;

const ROOM = { wall: '#c5ddd3', stripe: '#b8d3c8', base: '#fdf6e6', floor: '#e0a766', plank: '#cd9250' };
const EVENING = { wall: '#31485a', stripe: '#395268', base: '#d8c9a8', floor: '#7a5232', plank: '#6a4528' };
const DAY = { sky: '#bfe4f4', cloud: '#eaf7fc', far: '#b9dba0', near: '#9ccc7c', tuft: '#7fb562' };
const DUSK = { sky: '#27365c', cloud: '#3a4b75', far: '#33573f', near: '#3f6b48', tuft: '#588a5d' };

const round = (n: number, to = 10) => Math.round(n * to) / to;
const placed = (x: number, y: number, scale: number, body: string) => G(`translate(${round(x)},${round(y)}) scale(${round(scale, 1000)})`, body);

function room({ wall, stripe, base, floor, plank }: typeof ROOM): string {
  const stripes = Array.from({ length: 12 }, (_, i) => R(i * 30 + 8, 0, 8, SKIRTING, stripe)).join('');
  return R(0, 0, WIDTH, HEIGHT, wall) + stripes + R(0, SKIRTING, WIDTH, FLOOR - SKIRTING, base) + R(0, FLOOR, WIDTH, HEIGHT - FLOOR, floor)
    + L('M0,199 H340 M0,224 H340 M84,176 V198 M250,176 V198 M150,200 V223 M40,225 V250 M230,225 V250', plank, 2)
    + `<path d="M0,${FLOOR} H${WIDTH}" stroke="${INK}" stroke-width="1.8" opacity=".55"/>`;
}

function outside({ sky, cloud, far, near, tuft }: typeof DAY): string {
  const puff = (x: number, y: number, scale: number) => placed(x, y, scale, F('M-34,0 a13,13 0 0 1 3,-25 a19,19 0 0 1 36,-5 a14,14 0 0 1 22,13 a9,9 0 0 1 0,17z', cloud));
  const grass = [[18, 214], [132, 236], [212, 206], [318, 228], [70, 246], [268, 246]].map(([x, y]) => `M${x},${y} l-3,-7 M${x! + 4},${y} l1,-9 M${x! + 8},${y} l4,-6`).join(' ');
  return R(0, 0, WIDTH, HEIGHT, sky) + puff(70, 50, 1) + puff(262, 34, .8) + puff(190, 84, .6)
    + F('M0,168 C60,138 120,146 170,164 C220,140 290,136 340,160 V250 H0Z', far) + F('M0,190 C90,172 220,178 340,186 V250 H0Z', near) + L(grass, tuft, 2.4);
}

/** The same box as the picture, for everything laid over it. */
export const whole = (body: string): string => `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

/** What's behind everything. */
export const ground = (stage: Stage, night: boolean): string => whole(stage === 'room' ? room(night ? EVENING : ROOM) : outside(night ? DUSK : DAY));

const bodies = new Map<SeenId, string>();
/** A card's drawing as SVG, as written for its own box. */
function bodyOf(id: SeenId): string {
  let body = bodies.get(id);
  if (body === undefined) {
    body = drawingShapes(drawingOf(id)!.drawing)!.map(({ d, fill, line }) => `<path d="${d}" fill="${fill ?? 'none'}"${line ? ` stroke="${line.color}" stroke-width="${line.width}" stroke-linejoin="round" stroke-linecap="round"` : ''}/>`).join('');
    bodies.set(id, body);
  }
  return body;
}

/** A card's drawing standing at `x`, `y`, `height` tall. */
function stood(id: SeenId, x: number, y: number, height: number): string {
  const [left, top, w, h] = drawingOf(id)!.box as [number, number, number, number], scale = height / h;
  return placed(x - (left + w / 2) * scale, y - (top + h) * scale, scale, bodyOf(id));
}

/** One thing by itself, filling a square: what's in the tray. At `night` it has the pale edge a card's own drawing has on a dark card. */
export function pieceOf(id: ThingId, night: boolean): string {
  const [left, top, w, h] = drawingOf(id)!.box as [number, number, number, number], side = Math.max(w, h) + 8;
  const paper = night ? cutOut(drawingShapes(drawingOf(id)!.drawing)!).map((p) => `<path d="${p.d}" fill="${p.filled ? PAPER_EDGE : 'none'}" stroke="${PAPER_EDGE}" stroke-width="${p.width}" stroke-linejoin="round" stroke-linecap="round"/>`).join('') : '';
  return `<svg viewBox="${round(left + w / 2 - side / 2)} ${round(top + h / 2 - side / 2)} ${round(side)} ${round(side)}" xmlns="http://www.w3.org/2000/svg">${paper}${bodyOf(id)}</svg>`;
}

export interface Point { x: number; y: number }
export interface Box { x: number; y: number; width: number; height: number }

const xOf = (standing: readonly Standing[], id: SeenId) => standing.find((s) => s.id === id)?.x ?? WIDTH / 2;

/** Where the middle of a thing's base is at a place. */
export function spotAt(standing: readonly Standing[], of: PlaceId, relation: Relation): Point {
  const { scale, holds } = PLACES[of], hold = holds[relation]!;
  return { x: xOf(standing, of) + hold.x * scale, y: BACK + hold.y * scale };
}

/** How much of something shows over what's in front of it: nearly all of a low thing, and enough of a tall one to tell what it is. */
const SHOWS = 30;
function baseOf(standing: readonly Standing[], s: Standing): Point {
  if (!s.of || !s.relation) return { x: s.x ?? WIDTH / 2, y: isPlace(s.id) ? BACK : FRONT };
  const at = spotAt(standing, s.of, s.relation), { scale, holds } = PLACES[s.of], lip = holds[s.relation]!.lip;
  if (lip === undefined) return at;
  const { height } = sizeOf(s.id);
  return { x: at.x, y: Math.min(at.y, BACK + lip * scale + height - Math.min(SHOWS, height * .85)) };
}

/** What something takes up in the picture. */
export function boxIn(standing: readonly Standing[], id: SeenId): Box {
  const { x, y } = baseOf(standing, standing.find((s) => s.id === id) ?? { id }), { width, height } = sizeOf(id);
  return { x: x - width / 2, y: y - height, width, height };
}

/**
 * Everything in the picture, back to front, as layers to lay over one another: what's under something is behind it, what's
 * on or in it is in front, and what stands by itself is in front of the places. `fresh` is a layer of its own, to fall into place.
 */
export function layersOf(standing: readonly Standing[], fresh: SeenId | undefined, night: boolean): { fresh: boolean; svg: string }[] {
  const runs: { fresh: boolean; body: string }[] = [];
  const add = (body: string, isFresh = false) => {
    const last = runs[runs.length - 1];
    if (last && last.fresh === isFresh) last.body += body;
    else if (body) runs.push({ fresh: isFresh, body });
  };
  const thing = (s: Standing) => { const { x, y } = baseOf(standing, s); add(stood(s.id, x, y, THINGS[s.id as ThingId].height), s.id === fresh); };
  for (const s of standing) {
    if (!isPlace(s.id)) continue;
    const id = s.id, x = s.x ?? WIDTH / 2, at = (relation: Relation) => standing.filter((t) => t.of === id && t.relation === relation).forEach(thing);
    const part = (name: PartId) => add(placed(x, BACK, PLACES[id].scale, PARTS[name]({ night })));
    // In the basket is between its two halves. What's up a tree is among its leaves, so the trunk and what's under it come after.
    if (id === 'basket') { part('basketBack'); at('in'); part('basketFront'); continue; }
    const body = () => (drawingOf(id) ? add(stood(id, x, BACK, sizeOf(id).height)) : part(id as PartId));
    if (id === 'tree') { body(); at('on'); at('under'); } else { at('under'); body(); at('on'); }
  }
  for (const s of standing) if (!isPlace(s.id) && !s.of) thing(s);
  return runs.map((r) => ({ fresh: r.fresh, svg: whole(r.body) }));
}

/** A finger needs about this much of the picture, which is a little narrower than it is on a phone. */
const LEAST = 48;

/** Where to tap for each thing, the biggest first, so a small one on or in front of a big one is over it. */
export function tapsIn(standing: readonly Standing[]): { id: SeenId; box: Box }[] {
  return standing.map(({ id }) => {
    const b = boxIn(standing, id), px = Math.max(3, (LEAST - b.width) / 2), py = Math.max(3, (LEAST - b.height) / 2);
    return { id, box: { x: b.x - px, y: b.y - py, width: b.width + px * 2, height: b.height + py * 2 } };
  }).sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height);
}

export interface OpenSpot extends Point { of: PlaceId; relation: Relation }

/** Every place in the picture with nothing at it yet: the middle of the base of what would go there. */
export function openIn(standing: readonly Standing[]): OpenSpot[] {
  return standing.flatMap(({ id }) => (isPlace(id) ? RELATIONS.filter((r) => PLACES[id].holds[r] && !standing.some((t) => t.of === id && t.relation === r)).map((relation) => ({ of: id, relation, ...spotAt(standing, id, relation) })) : []));
}

const MARK = { width: 52, height: 30 };
/** The middle of an open spot's mark, above its base: in the basket, over its front. */
export const markAt = (s: OpenSpot): Point => {
  'worklet';
  return { x: s.x, y: s.y - (s.relation === 'in' ? 22 : 15) };
};
/** What to tap for an open spot, with a piece picked up. */
export const markBox = (s: OpenSpot): Box => { const { x, y } = markAt(s); return { x: x - MARK.width / 2 - 4, y: y - MARK.height / 2 - 9, width: MARK.width + 8, height: MARK.height + 18 }; };

/** How near something has to be let go for a spot to take it. */
const NEAR = 58;
/** The open spot a piece let go at `at` lands on, by its place in `spots`, or -1. Worked out as the finger moves, so on the UI thread. */
export function nearestSpot(spots: readonly OpenSpot[], at: Point): number {
  'worklet';
  let best = -1, far = NEAR;
  spots.forEach((s, i) => { const m = markAt(s), d = Math.hypot(m.x - at.x, m.y - at.y); if (d < far) { far = d; best = i; } });
  return best;
}

/** The marks where something can go: brighter once there's a piece in hand (`ready`), and the one it's over (`near`) the most. */
export function spotMarks(spots: readonly OpenSpot[], ready: boolean, near = -1): string {
  return whole(spots.map((s, i) => {
    const { x, y } = markAt(s), on = i === near;
    return `<ellipse cx="${round(x)}" cy="${round(y)}" rx="${MARK.width / 2}" ry="${MARK.height / 2}" fill="${on ? '#ffc93c' : '#ffe282'}" fill-opacity="${on ? 1 : ready ? .9 : .6}" stroke="${INK}" stroke-width="${on ? 3 : 2}"${on ? '' : ' stroke-dasharray="5 4"'}/>`
      + L(`M${round(x - 6)},${round(y)} h12 M${round(x)},${round(y - 6)} v12`, INK, 2.2);
  }).join(''));
}

const RING = { asked: '#eeb83e', right: '#5fbf82' };
/** A ring around what the question is about, with the rest of the picture dimmed. For where something is, it takes in what it's by. */
export function ringOn(q: PictureQuestion, right: boolean, night: boolean): string {
  const b = boxIn(q.standing, q.about), wide = q.ask === 'where', more = wide ? 20 : 9;
  const rx = round(Math.max(30, b.width / 2 + more)), ry = round(Math.max(28, b.height / 2 + more)), inside = (at: number, r: number, end: number) => round(Math.max(r + 3, Math.min(end - r - 3, at)));
  const cx = inside(b.x + b.width / 2, rx, WIDTH), cy = inside(b.y + b.height / 2 + (wide ? 6 : 0), ry, HEIGHT);
  return whole(`<path d="M0,0H${WIDTH}V${HEIGHT}H0Z M${round(cx - rx)},${cy} a${rx},${ry} 0 1 0 ${round(rx * 2)},0 a${rx},${ry} 0 1 0 ${round(-rx * 2)},0Z" fill="#1b1002" fill-opacity="${night ? .46 : .36}" fill-rule="evenodd"/>`
    + `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${right ? RING.right : RING.asked}" stroke-width="4"/>`);
}

/** The smallest a picture gets, as a share of the card's width: any smaller and its things are hard to tap. */
export const SMALLEST = 0.5;

/** How much of its full height the picture takes on a card `room` tall with `around` of other things on it, and whether that still isn't enough, so the card scrolls. */
export function pictureFit(room: number, around: number, full: number): { share: number; tight: boolean } {
  const share = (room - around) / full;
  return { share: Math.min(1, Math.max(SMALLEST, share)), tight: share < SMALLEST };
}
