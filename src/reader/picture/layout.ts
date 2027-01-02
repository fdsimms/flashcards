// Where each thing in a picture goes (picture.ts): worked out from the list alone, so the same list always gives the
// same picture. Pure, so it's tested.
import type { Placed } from './picture';
import { asWorn, isGround, isScene, THINGS, wornBy, wornIn, type Garment, type Relation, type ThingId, type Wear, type WornId } from './things';

export const WIDTH = 340, HEIGHT = 214;
/** Where the wall meets the floor. */
export const FLOOR = 154;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A thing where it's drawn: its base's middle, and its size. */
export interface Spot extends Placed {
  x: number;
  y: number;
  scale: number;
}

const EDGE = 6;
const STEP = 6;

/** What a thing covers, in the picture's own units, with the bag somebody is carrying beside them. */
export function boxOf(s: Spot): Box {
  const { size, sizes } = THINGS[s.thing];
  const [w, h] = (s.state && sizes?.[s.state]) || size;
  const [bag, , bagWide] = WORN_AT.bag, right = s.wear?.bag === undefined ? w / 2 : Math.max(w / 2, bag + bagWide);
  return { x: s.x - (w * s.scale) / 2, y: s.y - h * s.scale, width: (w / 2 + right) * s.scale, height: h * s.scale };
}

/** Where each thing somebody can have on is, about their feet (people.ts, `dressed`): its left, its top, its width and its height. */
const WORN_AT: Record<Garment, readonly [number, number, number, number]> = {
  hat: [-33, -151, 66, 33], glasses: [-20, -119, 40, 17], shirt: [-29, -88, 58, 45], dress: [-29, -88, 58, 76], pants: [-16, -46, 32, 39], shorts: [-17, -46, 34, 22], skirt: [-23, -48, 46, 31], shoes: [-21, -8, 42, 9],
  jacket: [-31, -88, 62, 50], tie: [-6, -86, 12, 34], scarf: [-18, -91, 36, 36], socks: [-14, -21, 28, 13], bag: [16, -50, 36, 37],
};
/** What shows of something under an open jacket. */
const UNDER_JACKET: Partial<Record<Garment, readonly [number, number, number, number]>> = { shirt: [-8, -84, 16, 40], dress: [-27, -46, 54, 34] };
/** What one thing they have on covers. */
export function wornBox(s: Pick<Spot, 'x' | 'y' | 'scale' | 'wear'>, garment: Garment): Box {
  const at = (s.wear?.jacket !== undefined && UNDER_JACKET[garment]) || WORN_AT[garment];
  const [x, y, width, height] = at.map((n) => n * s.scale) as [number, number, number, number];
  return { x: s.x + x, y: s.y + y, width, height };
}
/** What something picked covers, or null when it isn't there: a thing, or one thing somebody has on. */
export function boxOfPick(spots: readonly Spot[], id: string): Box | null {
  const worn = asWorn(id), s = spots.find((x) => x.thing === (worn?.who ?? id));
  return !s ? null : !worn ? boxOf(s) : s.wear?.[worn.garment] === undefined ? null : wornBox(s, worn.garment);
}

/** How much more than a thing its place to tap covers, and the least one is: about 44 points across a phone. */
const REACH = 4, LEAST = 38;
/** The least a piece of clothing covers: less, or a hat and shoes would leave nothing of who has them on. */
const LEAST_WORN = 22;

/**
 * Where a finger picks each thing, in the picture's own units: the biggest first, so a small thing in front of or on a big
 * one is over it, where a tap finds it. What somebody has on is over them, and under whatever is smaller than they are.
 */
export const placesToTap = (spots: readonly Spot[]): Place<ThingId | WornId>[] => {
  const wearing = new Map(spots.map((s) => [s.thing, wornPlaces(s, s.wear)]));
  return placesOver(spots.map((s) => ({ id: s.thing, box: boxOf(s) }))).flatMap((p) => [p, ...(wearing.get(p.id) ?? [])]);
};
const wornPlaces = (s: Spot, wear: Wear | undefined): Place<WornId>[] => wornIn(wear).map((g) => {
  const b = wornBox(s, g), height = Math.max(b.height, LEAST_WORN), y = b.y + (b.height - height) / 2;
  return { id: wornBy(s.thing, g), box: { ...b, y, height } };
}).sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height);

/** Somewhere to tap, and what it picks. */
export interface Place<Id extends string> {
  id: Id;
  box: Box;
}

/** The same for anything drawn there. */
export function placesOver<Id extends string>(drawn: readonly Place<Id>[]): Place<Id>[] {
  const reach = (from: number, size: number, end: number) => {
    const half = Math.max(size / 2 + REACH, LEAST / 2), middle = from + size / 2;
    const lo = Math.max(0, middle - half);
    return [lo, Math.min(end, middle + half) - lo] as const;
  };
  return [...drawn]
    .sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height)
    .map(({ id, box: b }) => {
      const [x, width] = reach(b.x, b.width, WIDTH), [y, height] = reach(b.y, b.height, HEIGHT);
      return { id, box: { x, y, width, height } };
    });
}

/** How much smaller what can be in a room is drawn outside, where there are houses and trees. */
const SMALLER = .82;
/** Whether it's outside: in one of those places, or with anything that's only there. */
export const isOutside = (things: readonly Pick<Placed, 'thing'>[]): boolean => things.some((p) => p.thing === 'sky' || isScene(p.thing) || THINGS[p.thing].outdoors);
export const scaleOf = (id: ThingId, outside: boolean): number => THINGS[id].scale * (outside && !THINGS[id].outdoors ? SMALLER : 1);

const LAST = { wall: 1, back: 2, floor: 3 } as const;
const turn = (id: ThingId) => (THINGS[id].fixed && THINGS[id].holds ? 0 : LAST[THINGS[id].stands.on]);

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/**
 * The things of `things` with where each is drawn, back to front. One that stands by itself takes its usual place, or
 * the nearest that covers the least of what's there already, in the list's order, so what's drawn stays put as more is
 * added. One the picture has a place for (`Placed.at`) is there, and `near` is where to look for one first. `like` is the picture it's a drawing of: a thing that stands by itself in both stands in the same place, so the
 * two can be compared at a glance.
 */
export function layOut(things: readonly Placed[], like: readonly Spot[] = [], near: ReadonlyMap<ThingId, number> = new Map()): Spot[] {
  const alone = things.filter((p) => !p.place && !isGround(p.thing));
  const kept = new Map(like.filter((s) => !s.place).map((s) => [s.thing, s]));
  const spots = new Map<ThingId, Spot>();
  // The big things first: a cat finds room by a door more easily than a door by a cat. What's on furniture goes with it,
  // since everything else keeps clear of that too.
  const order = [...alone].sort((a, b) => turn(a.thing) - turn(b.thing));
  const taken: Box[] = [], outside = isOutside(like) || isOutside(things);
  for (const p of order) {
    const { stands } = THINGS[p.thing], scale = scaleOf(p.thing, outside);
    const at = (x: number): Spot => ({ ...p, x, y: stands.y, scale });
    const wide = boxOf(at(0));
    const same = kept.get(p.thing)?.x ?? p.at, first = near.get(p.thing) ?? stands.x;
    let best = at(same ?? first);
    if (same === undefined) {
      const from = EDGE - wide.x, to = WIDTH - EDGE - wide.x - wide.width;
      const free = [...like.filter((s) => !s.place && !isGround(s.thing) && !spots.has(s.thing) && things.some((t) => t.thing === s.thing)).map(boxOf), ...taken];
      let least = Infinity;
      for (let x = from; x <= to; x += STEP) {
        const s = at(x), b = boxOf(s);
        const cost = free.reduce((sum, f) => sum + overlap(b, f) / Math.min(b.width * b.height, f.width * f.height), 0) + Math.abs(x - first) / 900;
        if (cost < least) { least = cost; best = s; }
      }
    }
    spots.set(p.thing, best);
    taken.push(...withHeld(best, things, outside).map(boxOf));
  }
  const far = (s: Spot) => LAST[THINGS[s.thing].stands.on];
  // The room itself is behind everything, and in nothing's way.
  const ground = things.filter((p) => isGround(p.thing)).map((p): Spot => ({ ...p, x: THINGS[p.thing].stands.x, y: THINGS[p.thing].stands.y, scale: 1 }));
  return [...ground, ...[...spots.values()].sort((a, b) => far(a) - far(b) || a.y - b.y).flatMap((s) => withHeld(s, things, outside))];
}

/**
 * A thing with what's under it behind it and what's on or in it in front, and what's on or in those, side by side in
 * the order they're listed. Drawn in front, a gift under a bed looked as if it stood before it.
 */
function withHeld(holder: Spot, things: readonly Placed[], outside: boolean): Spot[] {
  const held = (place: Relation) => {
    const hold = THINGS[holder.thing].holds?.[place];
    const here = hold ? things.filter((p) => p.of === holder.thing && p.place === place) : [];
    const scale = (p: Placed) => scaleOf(p.thing, outside);
    /** What's under a tree at the side of the picture stays in it. */
    const within = (p: Placed, x: number) => { const half = boxOf({ ...p, x: 0, y: 0, scale: scale(p) }).width / 2; return Math.min(WIDTH - half, Math.max(half, x)); };
    return here.flatMap((p, i) => withHeld({ ...p, x: within(p, holder.x + (-hold!.half + ((i + .5) * 2 * hold!.half) / here.length) * holder.scale), y: holder.y + hold!.y * holder.scale, scale: scale(p) }, things, outside));
  };
  const under = held('under'), inFront = !!THINGS[holder.thing].holds?.under?.front;
  return [...(inFront ? [] : under), holder, ...(inFront ? under : []), ...held('on'), ...held('in')];
}

// ==== a new picture's own arrangement ====

/** How many ways of setting a picture out are tried. */
const WAYS = 24;
/** The most of a thing that may be behind or in front of another: a dog lies before a door, and nobody stands in front of the TV. */
export const COVERED = .4;

/** How far in front of furniture something on the floor may reach, as a share of its width: any more and it looks as if it's under it. */
const BEFORE = .15;
const looksUnder = (a: Spot, b: Spot): boolean => {
  const before = THINGS[a.thing].stands.on === 'floor' && !THINGS[a.thing].fixed && !a.place && !!THINGS[b.thing].fixed && !!THINGS[b.thing].holds?.under;
  const x = boxOf(a), y = boxOf(b);
  return before && Math.min(x.x + x.width, y.x + y.width) - Math.max(x.x, y.x) > BEFORE * x.width;
};

/** The most of any one thing that what it isn't on, under or in is in front of or behind; all of it for something on the floor that looks as if it's under furniture. */
export function crowding(drawn: readonly Spot[]): number {
  const spots = drawn.filter((s) => !isGround(s.thing));
  const root = (s: Spot): ThingId => { const of = s.of && spots.find((x) => x.thing === s.of); return of ? root(of) : s.thing; };
  const all = spots.map((s) => ({ s, box: boxOf(s), root: root(s) }));
  const size = (b: Box) => b.width * b.height;
  // Everything over a thing together: two in front of a chair can leave as little of it as one that's larger.
  const most = Math.max(0, ...all.map((a) => all.reduce((sum, b) => sum + (a.root === b.root ? 0 : overlap(a.box, b.box) / size(a.box)), 0)));
  const under = all.some((a) => all.some((b) => a.root !== b.root && looksUnder(a.s, b.s)));
  return under ? 1 : most;
}

/**
 * The same things with a place across the room for each that stands by itself, other ones every time: in their usual places,
 * a door was always on the left and a bed on the right. Null when there's too much in it for everything to be seen.
 */
export function arranged(things: readonly Placed[], random: () => number = Math.random): Placed[] | null {
  let best: Spot[] = [], least = Infinity;
  for (let i = 0; i < WAYS && least > COVERED / 2; i++) {
    const spots = layOut(things, [], new Map(things.filter((p) => !p.place).map((p) => [p.thing, Math.round(random() * WIDTH)])));
    const covered = crowding(spots);
    if (covered < least) { least = covered; best = spots; }
  }
  return least > COVERED ? null : things.map((p) => (p.place || isGround(p.thing) ? p : { ...p, at: best.find((s) => s.thing === p.thing)!.x }));
}
