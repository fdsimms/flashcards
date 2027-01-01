// The people you meet at the bar and the friend you introduce them to (meeting.ts), drawn from the head to the table. Everyone
// is made of the same parts (hair, skin, what they have on), so a new person is only a line in `FACES`. See parts.ts for who may
// draw; the owner sees each new person before they go in.
import { E, F, G, INK, L, P } from './ink';
import { CHEEK, ears, face, skull, SKIN, SKIN_SHADE, type Mood } from './people';

/** A color, and the one it has in shade (clothes) or in the light (hair). */
type Two = readonly [string, string];
/** Skin, in shade and on the cheeks. */
const SKINS = { light: ['#f3cba6', '#dfa97f', '#f2a08c'], tan: [SKIN, SKIN_SHADE, CHEEK], brown: ['#b97d52', '#9c6440', '#cf7459'], dark: ['#8a5a3c', '#70452c', '#a95a45'] } as const;
const HAIRS = { black: ['#2e2a33', '#56505f'], dark: ['#4a2f2c', '#6e4a44'], brown: ['#7a4a2b', '#a06a44'], red: ['#b5562a', '#dc8350'], blond: ['#e2b04f', '#f5d78d'], gray: ['#b9b7bd', '#dddce0'] } as const satisfies Record<string, Two>;

/** Hair all round in curls: one bump after another along `points`. */
const curls = (points: readonly (readonly [number, number])[], close: string) => points.map(([x, y], i) => (i ? `A8.5,8.5 0 0 1 ${x},${y}` : `M${x},${y}`)).join(' ') + close;

interface Hair {
  /** Behind the neck and shoulders. */
  back?: string;
  /** Over the forehead, with a light in it. */
  front: string;
  shine: string;
}
const HAIR = {
  long: {
    back: 'M-25,-6 C-29,-34 -12,-38 1,-38 C15,-38 30,-33 26,-6 C26,8 30,20 35,34 C37,42 30,48 21,46 C17,45 15,40 14,34 H-14 C-15,40 -17,45 -21,46 C-30,48 -37,42 -35,34 C-30,20 -26,8 -25,-6Z',
    front: 'M-24,4 C-29,-26 -14,-34 3,-34 C19,-34 28,-22 24,4 C22,-8 18,-16 9,-21 C4,-13 -8,-9 -18,-10 C-21,-6 -23,-1 -24,4Z', shine: 'M-14,-24 C-9,-29 -2,-30.5 4,-30',
  },
  bob: {
    back: 'M-25,-6 C-29,-33 -13,-37 0,-37 C13,-37 29,-33 25,-6 C28,6 30,14 28,21 C23,26 15,25 11,19 H-11 C-15,25 -23,26 -28,21 C-30,14 -28,6 -25,-6Z',
    front: 'M-24,5 C-29,-24 -14,-33 0,-33 C14,-33 29,-24 24,5 C22,1 21,-5 20.5,-11 C12,-7.5 -12,-7.5 -20.5,-11 C-21,-5 -22,1 -24,5Z', shine: 'M-15,-22 C-10,-27 -4,-28.5 2,-28.5',
  },
  parted: {
    back: 'M-25,-6 C-29,-33 -13,-37 0,-37 C13,-37 29,-33 25,-6 C29,6 32,16 29,25 C23,29 16,27 12,20 H-12 C-16,27 -23,29 -29,25 C-32,16 -29,6 -25,-6Z',
    front: 'M-24,5 C-29,-24 -14,-33 0,-33 C14,-33 29,-24 24,5 C22,-6 15,-16 -4,-22 C-10,-16 -20,-8 -24,5Z', shine: 'M2,-28.5 C9,-27.5 14,-25 18,-20',
  },
  bun: {
    back: 'M-9,-29 C-20,-50 20,-50 9,-29Z M-25,-4 C-29,-30 -12,-35 0,-35 C12,-35 29,-30 25,-4 C25,8 20,14 14,16 H-14 C-20,14 -25,8 -25,-4Z',
    front: 'M-23,-2 C-26,-24 -12,-31 1,-30 C15,-31 26,-23 23,-2 C20,-6 18,-11 16,-16 C6,-12 -6,-13 -12,-18 C-14,-11 -19,-6 -23,-2Z', shine: 'M-14,-23 C-9,-27 -3,-28 3,-27.5',
  },
  tail: {
    back: 'M14,-28 C34,-34 44,-16 40,4 C38,16 40,24 46,30 C36,34 27,28 26,16 C25,4 26,-8 14,-12Z M-24,-4 C-28,-30 -12,-35 0,-35 C12,-35 28,-30 24,-4 C24,6 20,12 14,14 H-14 C-20,12 -24,6 -24,-4Z',
    front: 'M-23,-1 C-26,-24 -12,-31 1,-31 C15,-31 26,-23 23,-1 C21,-9 16,-17 6,-21 C-4,-18 -17,-14 -23,-1Z', shine: 'M-14,-22 C-9,-27 -3,-28.5 3,-28',
  },
  curls: {
    back: curls([[-25, 14], [-33, 6], [-35, -6], [-32, -18], [-24, -28], [-13, -35], [0, -37], [13, -35], [24, -28], [32, -18], [35, -6], [33, 6], [25, 14]], ' C18,20 -18,20 -25,14Z'),
    front: curls([[-22, 0], [-26, -11], [-22, -22], [-12, -29], [0, -31], [12, -29], [22, -22], [26, -11], [22, 0]], ' C21,-6 20,-10 17,-13 C13,-10 9,-11 7,-15 C4,-11 -2,-11 -5,-15 C-8,-10 -13,-10 -16,-13 C-19,-10 -21,-6 -22,0Z'), shine: 'M-17,-21 C-14,-25 -10,-27 -6,-27.5',
  },
  curlsLong: {
    back: curls([[-22, 40], [-33, 36], [-37, 25], [-35, 13], [-34, 1], [-33, -11], [-29, -23], [-19, -32], [-7, -37], [7, -37], [19, -32], [29, -23], [33, -11], [34, 1], [35, 13], [37, 25], [33, 36], [22, 40]], ' C14,36 12,30 12,24 H-12 C-12,30 -14,36 -22,40Z'),
    front: curls([[-22, 2], [-26, -9], [-23, -20], [-13, -28], [-1, -31], [11, -29], [21, -22], [26, -11], [22, 2]], ' C21,-7 16,-15 6,-20 C0,-13 -12,-9 -17,-11 C-20,-7 -21,-3 -22,2Z'), shine: 'M-17,-20 C-14,-24 -10,-26.5 -6,-27',
  },
  short: {
    front: 'M-23,-3 C-26,-20 -20,-30 -8,-30 C-4,-35 8,-34 12,-30 C22,-30 26,-18 23,-3 C20,-6 19,-9 18,-13 C12,-11 8,-14 6,-17 C0,-12 -10,-12 -16,-15 C-18,-10 -20,-6 -23,-3Z', shine: 'M-15,-22 C-11,-26 -6,-27 -2,-26.5',
  },
  swept: {
    front: 'M-23,-2 C-26,-13 -26,-24 -18,-28 C-12,-38 12,-40 21,-30 C28,-24 26,-10 23,-2 C21,-6 20,-10 19,-14 C8,-11 -6,-14 -14,-21 C-16,-15 -20,-9 -23,-2Z', shine: 'M-8,-29 C-2,-32.5 7,-32.5 13,-29',
  },
  buzz: {
    front: 'M-22.5,-4 C-25,-24 -10,-27.5 0,-27.5 C10,-27.5 25,-24 22.5,-4 C21,-7 19.5,-10 18.5,-14 C8,-17.5 -8,-17.5 -18.5,-14 C-19.5,-10 -21,-7 -22.5,-4Z', shine: 'M-13,-21 C-9,-23.5 -4,-24.3 0,-24.3',
  },
} satisfies Record<string, Hair>;

const BEARD = 'M-21.6,0 C-22.5,16 -12,26 0,26 C12,26 22.5,16 21.6,0 C19,5 15,7 10,5.5 C5,4 -5,4 -10,5.5 C-15,7 -19,5 -21.6,0Z';
const MUSTACHE = 'M0,5 C-3,2.5 -9,3 -12,8 C-8,9 -3,9 0,7 C3,9 8,9 12,8 C9,3 3,2.5 0,5Z';

// ==== what they have on, from the neck to the table ====

const BODY = 'M-38,0 C-41,-29 -33,-42 -14,-47 L14,-47 C33,-42 41,-29 38,0Z', SIDE = 'M22,-1 H37 C38,-20 34,-35 24,-42 C27,-28 27,-14 22,-1Z';
const SLEEVES = 'M-37,-22 C-43,-14 -44,-7 -42,-2 L-30,0 C-29,-6 -29,-13 -28,-18Z M37,-22 C43,-14 44,-7 42,-2 L30,0 C29,-6 29,-13 28,-18Z';
const TOPS = {
  /** A jacket, open over a T-shirt. */
  jacket: () => P('M-11,-47 L-9,0 H9 L11,-47 C6,-41 -6,-41 -11,-47Z', '#fbf3e2', 2.2),
  sweater: () => L('M-14,-47 C-8,-38 8,-38 14,-47', INK, 2.2),
  shirt: () => P('M-7,-46 L0,-37 L-10,-31 L-15,-44Z M7,-46 L0,-37 L10,-31 L15,-44Z', '#fffdf6', 2) + L('M0,-36 V0', INK, 1.8) + [-26, -15, -4].map((y) => E(4, y, 1.3, 1.3, INK, 0)).join(''),
  hoodie: (shade) => P('M-16,-50 C-22,-42 -14,-33 0,-31 C14,-33 22,-42 16,-50 C11,-41 -11,-41 -16,-50Z', shade, 2.2) + L('M-5,-32 V-20 M5,-32 V-22', '#fffdf6', 2.2),
  stripes: (shade) => [-33, -23, -13, -3].map((y) => L(`M${y < -30 ? -33 : -28},${y} H${y < -30 ? 33 : 28}`, shade, 3)).join('') + L('M-14,-47 C-8,-38 8,-38 14,-47', INK, 2.2),
  rollNeck: (shade) => P('M-9.5,-55 H9.5 L11,-44 C5,-40 -5,-40 -11,-44Z', shade, 2.2),
  vNeck: (_shade, skin) => P('M-9,-48 L0,-30 L9,-48 C5,-44 -5,-44 -9,-48Z', skin, 2.2),
} satisfies Record<string, (shade: string, skin: string) => string>;

interface Look {
  skin: keyof typeof SKINS;
  hair: keyof typeof HAIR;
  color: keyof typeof HAIRS;
  top: keyof typeof TOPS;
  cloth: Two;
  glasses?: true;
  beard?: true;
  mustache?: true;
  /** What color their earrings are. */
  earrings?: string;
}

/** The strangers, and under `friend` the friend in each language. */
export const FACES = {
  denim: { skin: 'tan', hair: 'long', color: 'dark', top: 'jacket', cloth: ['#4f86a8', '#3b6a88'] },
  green: { skin: 'tan', hair: 'swept', color: 'black', top: 'hoodie', cloth: ['#5f9c76', '#47795a'] },
  coral: { skin: 'dark', hair: 'curls', color: 'black', top: 'vNeck', cloth: ['#e8735a', '#c4563f'], earrings: '#f3c24f' },
  uncle: { skin: 'tan', hair: 'short', color: 'gray', top: 'shirt', cloth: ['#7fa9d8', '#5f88b6'], mustache: true },
  plum: { skin: 'light', hair: 'bob', color: 'gray', top: 'rollNeck', cloth: ['#8b5f97', '#6f487a'], glasses: true },
  flannel: { skin: 'light', hair: 'short', color: 'red', top: 'shirt', cloth: ['#c0473c', '#98352c'], beard: true },
  mint: { skin: 'light', hair: 'tail', color: 'blond', top: 'stripes', cloth: ['#fbf3e2', '#46a08f'] },
  navy: { skin: 'brown', hair: 'buzz', color: 'black', top: 'sweater', cloth: ['#3f5687', '#2e4169'], glasses: true },
  th: { skin: 'tan', hair: 'bob', color: 'black', top: 'sweater', cloth: ['#eeb13f', '#cb8c26'], earrings: '#e4574a' },
  es: { skin: 'tan', hair: 'short', color: 'black', top: 'shirt', cloth: ['#3f9d8f', '#2f7d72'], beard: true },
  fr: { skin: 'light', hair: 'parted', color: 'brown', top: 'stripes', cloth: ['#fbf3e2', '#35508f'] },
  de: { skin: 'light', hair: 'swept', color: 'blond', top: 'hoodie', cloth: ['#8f96a3', '#727986'], glasses: true },
  el: { skin: 'tan', hair: 'curlsLong', color: 'dark', top: 'vNeck', cloth: ['#d0587e', '#ab4264'], earrings: '#f3c24f' },
  en: { skin: 'dark', hair: 'buzz', color: 'black', top: 'jacket', cloth: ['#c98a3a', '#a66d28'] },
  ja: { skin: 'light', hair: 'long', color: 'black', top: 'rollNeck', cloth: ['#e9a0a8', '#cc7f89'] },
  nb: { skin: 'light', hair: 'short', color: 'blond', top: 'rollNeck', cloth: ['#4c6f9c', '#395680'], beard: true },
  pl: { skin: 'light', hair: 'bun', color: 'blond', top: 'sweater', cloth: ['#6aa86a', '#4e8a50'], earrings: '#e4574a' },
  ru: { skin: 'light', hair: 'swept', color: 'brown', top: 'rollNeck', cloth: ['#566070', '#414a58'] },
} as const satisfies Record<string, Look>;
export type FaceId = keyof typeof FACES;

/** One of them from the head to the table, which they sit behind: nothing below it is drawn. Their hands go on it after it (`handsOf`). */
export function bust(id: FaceId, mood: Mood): string {
  const look: Look = FACES[id], [skin, shade, cheek] = SKINS[look.skin], [color, light] = HAIRS[look.color], hair: Hair = HAIR[look.hair], [cloth, dark] = look.cloth;
  const under = look.top === 'stripes' ? cloth : dark;
  const collar = look.top === 'jacket' ? P('M-14,-48 L-22,-39 L-12,-27 L-7,-44Z M14,-48 L22,-39 L12,-27 L7,-44Z', cloth, 2.2) : '';
  const body = P(BODY, cloth) + (look.top === 'stripes' ? '' : F(SIDE, under)) + TOPS[look.top](dark, skin) + collar + P(SLEEVES, cloth, 2.2) + (look.top === 'stripes' ? L('M-41,-10 L-30,-9 M41,-10 L30,-9', dark, 3) : '');
  const neck = P('M-7.5,-56 H7.5 V-46 C5,-40.5 -5,-40.5 -7.5,-46Z', skin, 2.2);
  const head = ears(skin) + skull(skin, shade) + (look.beard ? P(BEARD, color, 2.2) + E(0, 10.5, 9, 6.2, skin, 0) : '') + face(mood, shade, cheek) + (look.mustache ? P(MUSTACHE, color, 1.8) : '')
    + P(hair.front, color, 2.2) + L(hair.shine, light, 2.4)
    + (look.glasses ? `<path d="M-15,.3 a6.5,6.5 0 1 0 13,0 a6.5,6.5 0 1 0 -13,0 M2,.3 a6.5,6.5 0 1 0 13,0 a6.5,6.5 0 1 0 -13,0 M-2,-.5 Q0,-2 2,-.5 M-15,-1 L-21,-3 M15,-1 L21,-3" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>` : '')
    + (look.earrings ? E(-23, 10, 2.6, 2.6, look.earrings, 1.6) + E(23, 10, 2.6, 2.6, look.earrings, 1.6) : '');
  const behind = hair.back ? G('translate(0,-72)', P(hair.back, color)) : '';
  return behind + neck + body + G('translate(0,-72)', head);
}

/** Only their face, for beside a line about them. */
export const faceAlone = (id: FaceId): string => `<svg viewBox="-34 -110 68 68" xmlns="http://www.w3.org/2000/svg"><rect x="-34" y="-110" width="68" height="68" fill="#e9dcf6"/>${bust(id, 'talking')}</svg>`;

/** Their hands on the edge of the table, `y`, at the size they're drawn. */
export const handsOf = (id: FaceId, x: number, y: number, scale: number): string => {
  const [skin] = SKINS[FACES[id].skin];
  return [-1, 1].map((side) => E(x + side * 33 * scale, y, 6.8, 4.8, skin, 2.2)).join('');
};
