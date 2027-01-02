// The bar (meeting.ts), drawn: the room, whoever is at the table from the head down (faces.ts), what's on it, and over them a
// thought bubble for each thing there is to find out. Words in a bubble or on a name plate are the screen's own text, laid
// over the picture (BarView.tsx). See parts.ts for who may draw; the owner sees each new drawing before it goes in.
import { widthInEms } from '../../core/headwordSize';
import { hasThai } from '../../core/script';
import { drawingShapes, INK, SHAPES_BOX } from '../../core/noteIcon';
import { bust, handsOf, type FaceId } from './faces';
import { MENU_CARD, served } from './foodParts';
import type { FoodId } from './foods';
import { E, F, G, L, P, R } from './ink';
import type { Mood } from './people';
import { SNACKS, type SnackId } from './snacks';

export const BAR_WIDTH = 340, BAR_HEIGHT = 222;
/** Where the table's edge is. */
const TOP = 160;
export const barSvg = (body: string) => `<svg viewBox="0 0 ${BAR_WIDTH} ${BAR_HEIGHT}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

// ==== the room ====

const at = (x: number, y: number, scale: number, body: string) => G(`translate(${x},${y}) scale(${scale})`, body);
const bottle = (x: number, y: number, color: string, light: string, h: number) => at(x, y, 1, P(`M-5,${-18 * h} C-5,${-22 * h} -2,${-22 * h} -2,${-25 * h} V${-31 * h} H2 V${-25 * h} C2,${-22 * h} 5,${-22 * h} 5,${-18 * h} V0 H-5Z`, color, 1.6) + F(`M-3,${-16 * h} h2 v${10 * h} h-2z`, light));
const TEAL = ['#7fb2a5', '#b9ddd3'], AMBER = ['#d9963e', '#f3c987'], RED = ['#a94f4f', '#d98b84'], BLUE = ['#6f8fc4', '#adc4ea'];
const SHELVES: readonly (readonly [number, number, string[], number])[] = [
  [110, 74, TEAL, 1], [122, 74, AMBER, 0.84], [134, 74, RED, 1.06], [206, 74, AMBER, 0.9], [218, 74, BLUE, 1.06], [230, 74, TEAL, 0.92],
  [110, 112, RED, 0.9], [122, 112, BLUE, 1], [218, 112, RED, 0.9], [230, 112, AMBER, 1],
];
const LIGHTS: readonly (readonly [number, number, string])[] = [[18, 13, '#ffd873'], [48, 17, '#ff9f7a'], [80, 11, '#ffd873'], [112, 5, '#9fe0cf'], [146, 7, '#ffd873'], [182, 15, '#ff9f7a'], [216, 17, '#ffd873'], [248, 11, '#9fe0cf'], [282, 4, '#ffd873'], [318, 5, '#ff9f7a']];
/** The bar's own shelf is far behind and faint, so whoever is in front of it isn't taken for the bartender. */
const ROOM = R(0, 0, BAR_WIDTH, BAR_HEIGHT, '#3d2c55') + R(0, 118, BAR_WIDTH, 44, '#33233f') + L(`M0,118 H${BAR_WIDTH}`, '#57406f', 2)
  + Array.from({ length: 8 }, (_, i) => L(`M${20 + i * 40},122 V${TOP}`, '#2b1d36', 2)).join('')
  + `<g opacity=".42">${P('M100,74 H240 V78 H100Z', '#8a5a34', 1.8)}${P('M100,112 H240 V116 H100Z', '#8a5a34', 1.8)}${SHELVES.map(([x, y, [color, light], h]) => bottle(x, y, color!, light!, h)).join('')}</g>`
  + L('M-6,4 Q42,26 86,8 Q128,-2 170,12 Q214,24 256,8 Q300,-4 346,10', '#1f1429', 2.4)
  + LIGHTS.map(([x, y, color]) => `<circle cx="${x}" cy="${y + 7}" r="13" fill="#ffcf70" opacity=".14"/>` + at(x, y, 1, R(-2, 0, 4, 4, '#1f1429') + E(0, 8, 4.2, 5, color, 1.6))).join('');
const TABLE = R(0, TOP, BAR_WIDTH, BAR_HEIGHT - TOP, '#b87844') + R(0, TOP - 3, BAR_WIDTH, 6, '#8d5729') + L('M10,186 H48 M118,212 H168 M268,182 H312 M220,216 H236', '#cf9160', 3.4);

// ==== what's on the table ====

// ==== the bubbles ====

/** What a bubble is for. The name has a plate on the table instead. */
export const BUBBLES = ['from', 'work', 'loves', 'hates'] as const;
export type BubbleId = (typeof BUBBLES)[number];
/** One with nothing in it yet is dashed; one with no drawing holds words, which the screen lays over it. `isNew`: it was something else last time. */
export type Bubble = { picture?: string; isNew?: true } | undefined;

interface Layout {
  /** The middle of each bubble, and how big it is. */
  bubbles: Record<BubbleId, readonly [number, number]>;
  scale: number;
  /** The middle of each name plate: the stranger's, then the friend's. */
  plates: readonly (readonly [number, number])[];
}
/** Across from one person, whose thoughts they are; or with two of them there, over the friend, who is being told. */
export const LAYOUTS = {
  one: { bubbles: { from: [56, 58], work: [50, 119], loves: [284, 58], hates: [290, 119] }, scale: 1.14, plates: [[170, 186]] },
  two: { bubbles: { from: [48, 50], work: [130, 46], loves: [212, 46], hates: [293, 50] }, scale: 0.9, plates: [[102, 186], [238, 186]] },
} as const satisfies Record<string, Layout>;
export const layoutOf = (friend: boolean): Layout => (friend ? LAYOUTS.two : LAYOUTS.one);
/** Where the tag on one that's new goes, from the bubble's middle at size 1, and how tall it is. The screen draws it, so its word is no bigger than the others. */
export const NEW_TAG = { x: -27, y: -19, height: 16 } as const;
/** A bubble's box at size 1, from its middle, for a tap on it, and the room inside it for words; and the room on a name plate. */
export const BUBBLE_BOX = { width: 84, height: 48 } as const, BUBBLE_ROOM = { width: 64, height: 30 } as const, PLATE_ROOM = { width: 58, height: 20 } as const;
/** How big words can be in that room, `px` being how wide a unit of the picture is on the screen: `wanted`, or what fits. */
export const wordSize = (lines: readonly string[], room: { width: number; height: number }, px: number, wanted: number): number =>
  Math.min(wanted, (room.width * px) / (Math.max(...lines.map((l) => l.length)) * LETTER), (room.height * px) / (lines.length * LINE));
/** How wide a bold letter is to its size, about, and how tall a line is. */
const LETTER = 0.58, LINE = 1.16;
/** A Thai line is taller, for what goes over and under its letters. */
const THAI_LINE = 1.5;
/** How big the app's way of writing a place is beside the place, and the smallest it can be and still be read. */
const UNDER = 0.64, READABLE = 9;
/** How big a place can be in a bubble, and what's under it, which is left out (0) where it would be too small to read. */
export function placeSizes({ word, english }: { word: string; english?: string }, room: { width: number; height: number }, px: number, wanted: number): { word: number; english: number } {
  const line = hasThai(word) ? THAI_LINE : LINE, wide = Math.min(wanted, (room.width * px) / widthInEms(word)), high = room.height * px;
  const both = Math.min(wide, high / (line + UNDER * LINE)), under = english ? Math.min(both * UNDER, (room.width * px) / widthInEms(english)) : 0;
  return under >= READABLE ? { word: both, english: under } : { word: Math.min(wide, high / line), english: 0 };
}

const CLOUD = 'M-30,13 C-41,12 -44,-2 -34,-7 C-36,-19 -22,-25 -14,-19 C-7,-28 9,-28 14,-19 C24,-25 37,-17 34,-7 C44,-2 41,12 30,13 C27,22 14,23 9,18 C3,24 -8,23 -11,18 C-16,23 -28,22 -30,13Z';
const FULL = '#fffdf6', EMPTY = '#3a2b4f', DASH = '#cbb8e6', PICKED = '#eeb83e';
/** What words over the picture are written in, and a name plate with and without its name. The bar is as dark by day. */
export const WORDS = { full: INK, empty: DASH } as const, PLATE = { full: { paper: FULL, edge: INK, ink: INK }, empty: { paper: '#8d5729', edge: '#f6ead0', ink: '#fbf3e2' } } as const, PICKED_EDGE = PICKED;
const dashed = (empty: boolean) => `fill="${empty ? EMPTY : FULL}" stroke="${empty ? DASH : INK}"`;
const puffs = (points: readonly (readonly [number, number, number])[], empty: boolean) => points.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" ${dashed(empty)} stroke-width="1.8"/>`).join('');
/** From their head up to each. */
const TRAILS: Record<BubbleId, readonly (readonly [number, number, number])[]> = { from: [[108, 74, 5], [124, 82, 3.4]], work: [[104, 112, 4.6], [120, 104, 3.2]], loves: [[232, 74, 5], [216, 82, 3.4]], hates: [[236, 112, 4.6], [220, 104, 3.2]] };
const TOLD_TRAIL = [[222, 76, 3], [212, 69, 4.2]] as const;
const BADGES: Record<BubbleId, string> = {
  from: P('M0,9 C-3,4 -7,1 -7,-3 A7,7 0 0 1 7,-3 C7,1 3,4 0,9Z', '#4279b6', 1.8) + E(0, -3, 2.4, 2.4, '#fff', 0),
  work: L('M-3,-5 V-7.5 H3 V-5') + P('M-8,-5 H8 V6 H-8Z', '#b0703a', 1.8) + L('M-8,0 H8', INK, 1.4),
  loves: P('M0,7 C-9,1 -8,-7 -3.5,-6.5 C-1.5,-6.5 0,-5 0,-3.5 C0,-5 1.5,-6.5 3.5,-6.5 C8,-7 9,1 0,7Z', '#e4574a', 1.8),
  hates: E(0, 0, 7.5, 7.5, '#fff', 1.8) + L('M-3.2,-3.2 L3.2,3.2 M3.2,-3.2 L-3.2,3.2', '#d0392b', 2.8),
};
/** A name tag, for the learner's own name, which has no bubble (the owner saw it on the mock, 2 January 2027). */
const NAME_TAG = `<rect x="-9" y="-5.5" width="18" height="13" rx="2.5" fill="#fff" stroke="${INK}" stroke-width="1.4"/>`
  + P('M-9,-1.5 V-3 a2.5,2.5 0 0 1 2.5,-2.5 h13 A2.5,2.5 0 0 1 9,-3 v1.5 Z', '#d9534a', 1.4) + L('M-5.5,3.2 H5.5', INK, 1.6) + L('M0,-9.5 V-5.5', INK, 1.4);
/** What something is about, as a small mark by itself: beside a word where there's no drawing. */
export const badgeAlone = (id: BubbleId | 'name'): string => `<svg viewBox="-13 -13 26 26" xmlns="http://www.w3.org/2000/svg">${R(-13, -13, 26, 26, FULL)}${id === 'name' ? NAME_TAG : BADGES[id]}</svg>`;

/** A drawing (core/noteIcon.ts), `size` across with its middle at 0,0. */
function drawn(value: string, size: number): string {
  const shapes = (drawingShapes(value) ?? []).map((s) => `<path d="${s.d}" fill="${s.fill ?? 'none'}"${s.line ? ` stroke="${s.line.color}" stroke-width="${s.line.width}" stroke-linejoin="round" stroke-linecap="round"` : ''}/>`).join('');
  return `<g transform="translate(${-size / 2},${-size / 2 - 1}) scale(${size / SHAPES_BOX})">${shapes}</g>`;
}

/** One by itself on paper, as light in dark mode: under the bar, and beside a line about it. */
export const drawingAlone = (value: string): string => `<svg viewBox="-30 -30 60 60" xmlns="http://www.w3.org/2000/svg">${R(-30, -30, 60, 60, FULL)}${drawn(value, 50)}</svg>`;

function bubble(id: BubbleId, full: Bubble, { bubbles, scale }: Layout, picked: boolean): string {
  const [x, y] = bubbles[id];
  return at(x, y, scale, `<path d="${CLOUD}" ${dashed(!full)} stroke-width="2.2" stroke-linejoin="round"${full ? '' : ' stroke-dasharray="5 5"'}/>`
    + (picked ? `<path d="${CLOUD}" fill="none" stroke="${PICKED}" stroke-width="5" stroke-linejoin="round"/>` : '')
    + (full?.picture ? drawn(full.picture, 40) : '') + (full ? G(id === 'from' ? 'translate(33,-22)' : 'translate(31,-17)', BADGES[id]) : ''));
}

// ==== all of it ====

/** Somewhere on the table: a dish on either side, or the glass in front of somebody. */
export type Spot = 'left' | 'right' | 'stranger' | 'learner' | 'friend';
type Spots = Partial<Record<Spot, readonly [x: number, y: number, scale: number]>>;
const ALONE: Spots = { right: [294, 210, 0.98], left: [44, 206, 0.98], stranger: [232, 197, 0.96], learner: [110, 210, 1] };
const TOGETHER: Spots = { right: [300, 209, 0.9], left: [37, 211, 0.9], stranger: [152, 200, 0.84], learner: [190, 210, 0.88], friend: [264, 196, 0.78] };
const spotsOf = (friend: boolean): Spots => (friend ? TOGETHER : ALONE);

/** Who is there, and what's on the table (orders.ts), or the bowls there before there was a menu. */
export interface Bar { face: FaceId; snacks: readonly SnackId[]; friend: FaceId; table: Partial<Record<Spot, FoodId | 'menu'>> }

/** What's at a spot, if anything. */
function laid({ snacks, table }: Bar, spot: Spot, [x, y, scale]: readonly [number, number, number]): string {
  const id = table[spot], bowl = spot === 'right' ? snacks[0] : spot === 'left' ? snacks[1] : undefined;
  return id ? at(x, y, 1, id === 'menu' ? G(`scale(${scale})`, MENU_CARD) : served(id, scale)) : bowl ? at(x, y, scale, SNACKS[bowl]) : '';
}
/** What's on the table, from the back. `only`: just there, for what has just been put down. */
export const barTable = (bar: Bar, friend: boolean, only: (spot: Spot) => boolean = () => true): string =>
  (['stranger', 'friend', 'learner', 'right', 'left'] as const).map((spot) => { const where = spotsOf(friend)[spot]; return where && only(spot) ? laid(bar, spot, where) : ''; }).join('');

const isDish = (spot: Spot): boolean => spot === 'left' || spot === 'right';
/** Where something on the table is, for a tap on it: its middle and its size. Nothing's there for a friend who hasn't come. */
export function spotBox(spot: Spot, friend: boolean): { x: number; y: number; width: number; height: number } | undefined {
  const where = spotsOf(friend)[spot];
  if (!where) return undefined;
  const [x, y, scale] = where, [up, width, height] = isDish(spot) ? [20, 70, 56] : [25, 40, 62];
  return { x, y: y - up * scale, width: width * scale, height: height * scale };
}
/** What shows around one that's been picked, drawn under it. */
export function spotRing(spot: Spot, friend: boolean): string {
  const where = spotsOf(friend)[spot];
  if (!where) return '';
  const [x, y, scale] = where, [cy, rx, ry] = isDish(spot) ? [-5, 41, 13] : [0, 28, 10];
  return at(x, y, isDish(spot) ? scale : 1, `<ellipse cx="0" cy="${cy}" rx="${rx}" ry="${ry}" fill="${PICKED}"/>`);
}

/** Everything behind the bubbles but what's on the table. `friend`: how the friend looks, once they're there. */
export function barBehind({ face, friend: other }: Bar, mood: Mood, friend?: Mood): string {
  if (!friend) return ROOM + at(170, TOP, 1.06, bust(face, mood)) + TABLE + handsOf(face, 170, TOP + 0.5, 1.06);
  return ROOM + at(102, TOP + 2, 0.86, bust(face, mood)) + at(238, TOP + 2, 0.86, bust(other, friend)) + TABLE + handsOf(face, 102, TOP + 0.5, 0.86) + handsOf(other, 238, TOP + 0.5, 0.86);
}

/** The bubbles, and the trail up to each. `only`: just these, for the ones that have just filled. */
export function barBubbles(friend: boolean, full: Readonly<Partial<Record<BubbleId, Bubble>>>, picked: BubbleId | undefined, only: readonly BubbleId[] = BUBBLES): string {
  const layout = layoutOf(friend);
  return (friend ? puffs(TOLD_TRAIL, false) : only.map((id) => puffs(TRAILS[id], !full[id])).join('')) + only.map((id) => bubble(id, full[id], layout, picked === id)).join('');
}
