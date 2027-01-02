// The place of a role-play with the tutor (play.ts), drawn from a short description (server/reader role_play.py): what's under
// and behind her, what she stands at, what she wears, and things from Franki's own drawings or drawn by Claude for a place.
// So any situation has a picture, and none is drawn by hand (the owner's choice, 2 January 2027, over a scene made for each one).
// The types are the server's, so a part it can name and this can't draw fails the typecheck. Pure, so it's tested.
import { drawingShapes, MAX_SHAPES_LENGTH, SHAPES_BOX } from '../../core/noteIcon';
import type { components } from '../apiTypes.gen';
import { bust, PIM } from './faces';
import LESSON from './lessonDrawings.json';
import { E, G, INK, L, P, R } from './ink';

export type Stage = components['schemas']['StageOut'];
type Worn = Stage['wears'];
type Two = readonly [string, string];
/** Drawings by name: `|`-separated shapes, as a note's picture is (core/noteIcon.ts). */
export type Drawings = Readonly<Record<string, string>>;

export const STAGE_WIDTH = 340, STAGE_HEIGHT = 214;

const SKY: Record<Stage['sky'], string> = { day: '#bfe3ee', evening: '#f6c79a', night: '#2f3358', wall: '#f0d9b4', green: '#cfe3c8', white: '#e9eef0' };
/** Each ground, and the line where it starts. */
const GROUND: Record<Stage['ground'], Two> = {
  sea: ['#7cc0cf', '#5ba6b8'], lake: ['#6fb7a4', '#4f9986'], sand: ['#f0dba8', '#d9bd82'], grass: ['#9cc98a', '#7cae6b'],
  street: ['#a9a39b', '#8d877f'], floor: ['#d8b58c', '#bd9669'], tiles: ['#cfd9dc', '#b0bfc4'],
};
const FRONT: Record<Stage['front'], Two> = { counter: ['#a9713d', '#7d4f28'], table: ['#fbf3e2', '#d9c9a4'], desk: ['#8ccabe', '#5fa598'], rail: ['#b07a44', '#7d4f28'], car: ['#e35d8f', '#b53f6c'] };
/** What she has on, and in shade. */
const CLOTH: Record<Worn['color'], Two> = {
  red: ['#d9534a', '#b23c35'], orange: ['#e88b3c', '#c56d24'], yellow: ['#f0c04a', '#cf9d27'], green: ['#5f9c76', '#47795a'], teal: ['#3f9c94', '#2d766f'],
  'light-blue': ['#8fbfe0', '#6a9cc0'], blue: ['#4a7fc0', '#35619a'], navy: ['#3f5687', '#2e4169'], purple: ['#8b5f97', '#6f487a'], pink: ['#dd7fa6', '#ba5f86'],
  brown: ['#a9713d', '#85552a'], cream: ['#fbf3e2', '#d9c9a4'], white: ['#fffdf6', '#ddd6c4'], gray: ['#a8adb5', '#858b95'], black: ['#4a4653', '#34313c'],
};

/** Over her top, drawn on `bust`'s body: her neck is at -47 and what she stands behind at 0. */
const OVER: Record<Worn['over'], (color: string, dark: string) => string> = {
  none: () => '',
  apron: (c) => L('M-15,-31 L-20,-46 M15,-31 L20,-46', INK, 7) + L('M-15,-31 L-20,-46 M15,-31 L20,-46', c, 3.6) + P('M-18,0 V-29 Q-18,-32 -15,-32 H15 Q18,-32 18,-29 V0Z', c),
  vest: (c) => P('M-34,0 V-37 Q-26,-44 -15,-46 L-6,-24 V0Z M34,0 V-37 Q26,-44 15,-46 L6,-24 V0Z', c) + L('M-33,-14 H-7 M33,-14 H7', '#fffdf6', 4),
  badge: (c) => L('M-11,-46 L0,-22 L11,-46', INK, 5) + L('M-11,-46 L0,-22 L11,-46', c, 2.6) + P('M-7,-22 H7 V-7 H-7Z', '#fffdf6', 1.8) + L('M-4,-17 H4 M-4,-12 H2', '#8d877f', 1.6),
  sash: (c, dark) => P('M-27,-41 L-17,-46 L30,-8 V0 H16Z', c, 2.2) + L('M-21,-40 L24,-4', dark, 1.8),
  coat: () => P('M-38,0 C-41,-29 -33,-42 -14,-47 L-5,-22 V0Z M38,0 C41,-29 33,-42 14,-47 L5,-22 V0Z', '#fffdf6') + P('M14,-22 h12 v9 h-12z', '#fffdf6', 1.8),
  scarf: (c, dark) => P('M4,-40 L15,-41 L19,-12 H6Z', dark, 2.2) + P('M-16,-50 C-10,-44 10,-44 16,-50 C20,-44 18,-36 12,-34 C4,-31 -4,-31 -12,-34 C-18,-36 -20,-44 -16,-50Z', c, 2.2),
  tie: (c, dark) => P('M-4,-37 H4 L6,-9 L0,-2 L-6,-9Z', c, 2) + P('M-5,-42 H5 L3.5,-35 H-3.5Z', dark, 2),
};
const HEAD: Record<Worn['head'], (color: string, dark: string) => string> = {
  none: () => '',
  straw: () => P('M-38,-92 C-24,-100 -18,-118 0,-118 C18,-118 24,-100 38,-92 C22,-84 -22,-84 -38,-92Z', '#eccb7d') + L('M-22,-97 C-8,-92 8,-92 22,-97', '#c0473c', 4.5),
  cap: (c, dark) => P('M-26,-88 C-28,-112 -14,-116 0,-116 C14,-116 28,-112 26,-88 C14,-94 -14,-94 -26,-88Z', c) + P('M-24,-90 C-10,-97 14,-97 34,-86 C22,-82 4,-88 -24,-90Z', dark, 2.2),
  flower: () => [0, 72, 144, 216, 288].map((a) => G(`translate(-21,-94) rotate(${a})`, E(0, -5.6, 3.6, 5, '#fffdf6', 1.6))).join('') + E(-21, -94, 2.8, 2.8, '#eeb83e', 1.4),
  chef: () => P('M-22,-92 L-25,-106 C-38,-110 -34,-128 -19,-126 C-14,-138 14,-138 19,-126 C34,-128 38,-110 25,-106 L22,-92 C10,-97 -10,-97 -22,-92Z', '#fffdf6') + L('M-10,-100 L-12,-113 M10,-100 L12,-113', '#d9c9a4', 2),
  helmet: (c, dark) => P('M-29,-76 C-33,-112 -16,-119 0,-119 C16,-119 33,-112 29,-76 C25,-86 22,-90 18,-91 C8,-95 -8,-95 -18,-91 C-22,-90 -25,-86 -29,-76Z', c) + L('M0,-118 C-1,-110 -1,-102 0,-95', dark, 4),
};

/** Where the middle of something behind her is, across. */
const X: Record<Stage['behind'][number]['where'], number> = { 'far left': 40, left: 92, right: 250, 'far right': 302 };
const SIZE: Record<Stage['behind'][number]['size'], number> = { small: 54, medium: 76, large: 108 };
/** As big as either is when two stand on the same side, so that neither is lost behind the other. */
const SHARED = 78;
const TABLE_TOP = 138, ON_TABLE = 62;
/** Across what she stands at, by how many things are on it. */
const SPREAD: readonly (readonly number[])[] = [[], [70], [62, 276], [52, 170, 288]];
const WATER = L('M14,112 q6,-5 12,0 t12,0 M120,106 q6,-5 12,0 t12,0 M212,110 q6,-5 12,0 t12,0 M300,124 q6,-5 12,0 t12,0', '#e9f7f6', 2.4);
const BULBS: readonly (readonly [number, number])[] = [[30, 25], [62, 32], [96, 33], [130, 28], [210, 28], [244, 33], [278, 32], [312, 24]];
const LIGHTS = L('M-4,10 C60,40 110,40 170,16 C230,40 290,40 344,10', INK, 1.8) + BULBS.map(([x, y]) => E(x, y + 5, 4.4, 5.2, '#ffd86b', 1.6)).join('');

/** One drawing on its own, in its box of `SHAPES_BOX`; empty for one that can't be read. */
const art = (shapes: string | undefined): string => (drawingShapes(shapes ?? '') ?? []).map((s) => `<path d="${s.d}" fill="${s.fill ?? 'none'}"${s.line ? ` stroke="${s.line.color}" stroke-width="${s.line.width}" stroke-linejoin="round" stroke-linecap="round"` : ''}/>`).join('');
/** One standing on `y`. */
const put = (shapes: string | undefined, x: number, y: number, size: number): string => { const a = art(shapes); return a && G(`translate(${x - size / 2},${y - size}) scale(${size / SHAPES_BOX})`, a); };
/** One by itself, to ask whether it looks right. */
export const drawingAlone = (shapes: string | undefined): string => `<svg viewBox="0 0 ${SHAPES_BOX} ${SHAPES_BOX}" xmlns="http://www.w3.org/2000/svg">${art(shapes)}</svg>`;

const isInside = (s: Stage): boolean => s.ground === 'floor' || s.ground === 'tiles';
/** Where the ground starts. */
const lineOf = (s: Stage): number => (isInside(s) ? 118 : 96);

/** The tutor in costume, in the place. A drawing that isn't in `drawings` (yet) is left out. */
export function stageSvg(s: Stage, drawings: Drawings, mood: Stage['mood'] = s.mood): string {
  const inside = isInside(s), line = lineOf(s), stands = line + (inside ? 14 : 12);
  const [ground, edge] = GROUND[s.ground], [front, under] = FRONT[s.front], w = s.wears;
  const side = (where: string) => where.includes('left');
  // What's further off is drawn first, so what's close to her is in front of it.
  const behind = [...s.behind].sort((a, b) => Number(b.where.startsWith('far')) - Number(a.where.startsWith('far')))
    .map((b) => put(drawings[b.drawing], X[b.where], stands, Math.min(SIZE[b.size], s.behind.some((o) => o !== b && side(o.where) === side(b.where)) ? SHARED : Infinity))).join('');
  const her = G(`translate(170,${TABLE_TOP}) scale(.92)`, bust({ ...PIM, top: w.top, cloth: CLOTH[w.color] }, mood) + OVER[w.over](...CLOTH[w.over_color]) + HEAD[w.head](...CLOTH[w.head_color]));
  const hands = [140, 200].map((x) => E(x, TABLE_TOP - 0.5, 6.4, 4.4, '#f3cba6', 2.2)).join('');
  const counter = s.front === 'car'
    // From the back seat: the roof and the two front pillars, with the dashboard under her.
    ? P('M-10,-10 H350 V44 H300 C296,26 284,20 262,20 H78 C56,20 44,26 40,44 H-10Z', front) + P('M-10,30 H44 V132 H296 V30 H350 V230 H-10Z', front) + L('M40,134 H300', under, 6) + P('M248,160 h34 v9 h-34z', '#fbf3e2', 2)
    : R(0, TABLE_TOP, STAGE_WIDTH, STAGE_HEIGHT - TABLE_TOP, front) + R(0, TABLE_TOP - 3, STAGE_WIDTH, 6, under) + (s.front === 'rail' ? L('M0,160 H340 M0,184 H340', under, 2.4) : '') + hands;
  const on = s.front === 'car' ? [] : s.table.slice(0, SPREAD.length - 1), at = SPREAD[on.length] ?? [];
  return `<svg viewBox="0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}" xmlns="http://www.w3.org/2000/svg">${[
    R(0, 0, STAGE_WIDTH, STAGE_HEIGHT, SKY[s.sky]),
    s.ground === 'sand' ? R(0, line - 16, STAGE_WIDTH, 18, GROUND.sea[0]) + R(0, line - 17, STAGE_WIDTH, 3, GROUND.sea[1]) : '',
    R(0, line, STAGE_WIDTH, STAGE_HEIGHT - line, ground), R(0, line - 1, STAGE_WIDTH, 4, edge),
    s.ground === 'sea' || s.ground === 'lake' ? WATER : '', s.lights ? LIGHTS : '', behind, her, counter,
    on.map((name, i) => put(drawings[name], at[i]!, 206, ON_TABLE)).join(''),
  ].join('')}</svg>`;
}

/** What the picture goes on as where the page is wider than it is: each color, from the top, with how much of the height it takes. */
export function stageBands(s: Stage): { color: string; tall: number }[] {
  const line = lineOf(s);
  if (s.front === 'car') return [{ color: FRONT.car[0], tall: STAGE_HEIGHT }];
  const sea = s.ground === 'sand' ? [{ color: GROUND.sea[1], tall: 3 }, { color: GROUND.sea[0], tall: 13 }] : [];
  const [ground, edge] = GROUND[s.ground], [front, under] = FRONT[s.front];
  return [
    { color: SKY[s.sky], tall: line - (sea.length ? 17 : 1) }, ...sea, { color: edge, tall: 4 }, { color: ground, tall: TABLE_TOP - 6 - line },
    { color: under, tall: 6 }, { color: front, tall: STAGE_HEIGHT - TABLE_TOP - 3 },
  ];
}

/** Every drawing in a place, by name. */
export const drawnIn = (s: Stage): string[] => [...new Set([...s.behind.map((b) => b.drawing), ...s.table])];
/** A drawing's name as it's said: palm-tree, palm tree. */
export const named = (drawing: string): string => drawing.replace(/-/g, ' ');

// ==== kept with a conversation ====

const has = <T extends string>(of: Readonly<Record<T, unknown>>, v: unknown): v is T => typeof v === 'string' && Object.hasOwn(of, v);
const MOODS: Record<Stage['mood'], true> = { talking: true, laughing: true, listening: true };
const TOPS: Record<Worn['top'], true> = { shirt: true, sweater: true, jacket: true, hoodie: true, stripes: true, rollNeck: true, vNeck: true };
const words = (v: unknown): string[] => (Array.isArray(v) ? v : []).filter((s): s is string => typeof s === 'string' && !!s);

/**
 * A place as it was saved, or as a server newer than this app sent it: a part this can't draw becomes the plainest one there
 * is, so a new kind of hat never stops a conversation. Undefined when it isn't a place at all.
 */
export function readStage(v: unknown): Stage | undefined {
  const s = v as Partial<Stage> | null | undefined;
  if (!s || typeof s !== 'object' || !s.wears || typeof s.wears !== 'object') return undefined;
  const w = s.wears as Partial<Worn>;
  return {
    mood: has(MOODS, s.mood) ? s.mood : 'talking',
    sky: has(SKY, s.sky) ? s.sky : 'day', ground: has(GROUND, s.ground) ? s.ground : 'street', lights: s.lights === true, front: has(FRONT, s.front) ? s.front : 'table',
    wears: {
      top: has(TOPS, w.top) ? w.top : 'shirt', color: has(CLOTH, w.color) ? w.color : 'light-blue',
      over: has(OVER, w.over) ? w.over : 'none', over_color: has(CLOTH, w.over_color) ? w.over_color : 'white',
      head: has(HEAD, w.head) ? w.head : 'none', head_color: has(CLOTH, w.head_color) ? w.head_color : 'red',
    },
    behind: (Array.isArray(s.behind) ? s.behind : []).flatMap((b) => (typeof b?.drawing === 'string' && has(X, b.where) ? [{ drawing: b.drawing, where: b.where, size: has(SIZE, b.size) ? b.size : 'medium' }] : [])),
    table: words(s.table),
  };
}

/** The drawings that came with one, leaving out any that can't be drawn. */
export const readDrawings = (v: unknown): Record<string, string> =>
  Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].length <= MAX_SHAPES_LENGTH && !!drawingShapes(e[1])));

// ==== the one on the start screen ====

/** A beach, for the start screen and the row that opens it, before there's any place. */
export const SAMPLE_STAGE: Stage = {
  mood: 'laughing', sky: 'day', ground: 'sand', lights: false, front: 'table',
  wears: { top: 'stripes', color: 'light-blue', over: 'none', over_color: 'white', head: 'straw', head_color: 'red' },
  behind: [{ drawing: 'palm', where: 'far left', size: 'large' }, { drawing: 'palm', where: 'far right', size: 'medium' }], table: ['mango', 'juice'],
};
const FROND = '#5f9c76~2.4 ';
export const SAMPLE_DRAWINGS: Drawings = {
  mango: LESSON.mango, juice: LESSON.juice,
  palm: `#a9713d~2.4 M53,118C59,92 59,70 52,45L60,43C68,70 68,92 66,118Z|${FROND}M56,44C36,43 22,55 17,75C32,62 44,52 56,44Z|${FROND}M56,44C78,43 93,57 97,78C81,64 69,53 56,44Z|${FROND}M56,44C40,20 19,23 7,41C26,36 41,38 56,44Z|${FROND}M56,44C72,18 97,23 110,43C91,36 74,38 56,44Z|#7ab58d~2.4 M56,44C49,27 53,14 67,5C70,22 67,35 56,44Z`,
};
