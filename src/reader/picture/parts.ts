// What the pictures are made of (picture.ts): each thing drawn by itself, so a picture is put together from the words
// it needs and any one of them can change without the rest. Each stands on (0,0): x runs both ways from its middle,
// and y up from its base is negative. Claude drew them, which the owner allows from Opus or Sonnet 5.6 or newer (31
// December 2026, over only emoji and Tabler icons: earlier models couldn't draw this well). A new one is shown to the
// owner before it goes in.
import { E, F, G, INK, L, P } from './ink';
import { drawingShapes } from '../../core/noteIcon';
import { CLOTH } from './cloth';
import { dressed, standing } from './people';
import ROOM_DRAWINGS from './roomDrawings.json';
import type { Color, PartId, Look, Wear, Wearer } from './things';

/** `night`: it's dark out, which a window shows. */
type Drawing = (look: Look & { wear?: Wear; night?: boolean }) => string;

/** The things drawn as they are on their cards (`npm run catalog:room`): `drawings/` itself isn't in the app. Each stands on (0,0) like the rest. */
const CARD_IDS = ['sofa', 'closet', 'washer', 'lamp', 'clock', 'mirror', 'painting', 'girl', 'boy', 'baby', 'rabbit', 'chicken', 'pig', 'monkey', 'elephant', 'turtle', 'mouse', 'apple', 'watermelon', 'pineapple', 'cake', 'coffee', 'milk', 'backpack', 'ball', 'doll', 'newspaper', 'computer',
  'armchair', 'shelf', 'stove', 'trashcan', 'ladder', 'broom', 'pot', 'bottle', 'towel', 'alarmclock', 'oranges', 'tomato', 'corn', 'grapes', 'bread', 'icecream', 'durian', 'beer', 'suitcase', 'telephone', 'violin', 'wallet',
  'tiger', 'snake', 'bear', 'car', 'bus', 'taxi', 'motorbike', 'bicycle', 'tuktuk', 'house', 'store', 'school', 'hotel', 'tree', 'cow', 'horse', 'goat', 'duck', 'dolphin', 'sun'] as const satisfies readonly PartId[];
/** The shapes of a box that are behind what's in it: its inside and the two far flaps. */
const BOX_BACK: readonly number[] = [0, 5, 6];
/** The hotel's card has a suitcase beside it, which in a picture would be one to say. */
const HOTEL_LUGGAGE: readonly number[] = [18, 19, 20];
function shapesOf(id: keyof typeof ROOM_DRAWINGS, which: (i: number) => boolean = () => true): string {
  return (drawingShapes(ROOM_DRAWINGS[id]) ?? []).filter((_, i) => which(i))
    .map((s) => `<path d="${s.d}" fill="${s.fill ?? 'none'}"${s.line ? ` stroke="${s.line.color}" stroke-width="${s.line.width}" stroke-linejoin="round" stroke-linecap="round"` : ''}/>`).join('');
}
function fromCards(): Record<(typeof CARD_IDS)[number], Drawing> {
  const out: Partial<Record<(typeof CARD_IDS)[number], Drawing>> = {};
  for (const id of CARD_IDS) out[id] = () => shapesOf(id);
  return out as Record<(typeof CARD_IDS)[number], Drawing>;
}
/** In what's been said of their clothes, where that's part of the picture. */
const somebody = (who: Wearer, { state, wear }: Look & { wear?: Wear }) => (wear ? dressed(who, state, wear) : standing(who, state));

const DRAWN: Record<PartId, Drawing> = {
  noodles: () => noodleBowl(),
  bowl: () => bowl(),
  plate: () => E(0, -15, 46, 15, '#dfe9f2') + E(0, -18, 46, 15, '#fbfcfd') + E(0, -17.5, 30, 8.6, '#eaf1f6', 1.5) + L('M-37,-22 C-30,-28 -16,-30.5 -4,-30.6', '#7fa9d6', 2.4) + L('M37,-14 C30,-8 16,-5.6 4,-5.4', '#7fa9d6', 2.4),
  glass: () => F('M-20,-58 L-15.5,-3 L15.5,-3 L20,-58Z', '#dff1f7') + F('M8,-54 L6,-9 L14,-9 L18,-56Z', '#bcdfec') + E(0, -58, 20, 5.4, '#f4fbfd', 0) + F('M-15.8,-8 L-15.2,-3 Q-15,-1 -11,-1 H11 Q15,-1 15.2,-3 L15.8,-8 Q0,-4.5 -15.8,-8Z', '#a9d2e2') + `<path d="M-20,-58 L-15.5,-4 Q-15,0 -11,0 L11,0 Q15,0 15.5,-4 L20,-58" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>` + `<ellipse cx="0" cy="-58" rx="20" ry="5.4" fill="none" stroke="${INK}" stroke-width="2.2"/>` + L('M-13,-46 L-10.5,-15', '#fff', 3.2),
  egg: () => G('translate(-15,0)', P('M0,-46 C12,-46 19,-28 19,-17 C19,-6 11,0 0,0 C-11,0 -19,-6 -19,-17 C-19,-28 -12,-46 0,-46Z', '#efb98a') + F('M8,-4 C15,-7 17,-14 16,-22 C12,-12 6,-6 -4,-3 C0,-1.6 4,-2 8,-4Z', '#d8986a') + L('M-9,-31 C-12,-26 -13,-21 -13,-17', '#fff4e6', 3))
    + G('translate(19,0) rotate(6)', P('M0,-38 C11,-38 18,-25 18,-15 C18,-5 10,0 0,0 C-10,0 -18,-5 -18,-15 C-18,-25 -11,-38 0,-38Z', '#fffdf6') + E(0, -15, 9.6, 9.6, '#f7b52c', 1.6) + L('M-4,-19 C-3,-20.6 -1.6,-21.4 0,-21.4', '#fff0b8', 2.2)),
  shrimp: () => shrimp(),
  lime: () => G('translate(-14,0)', P('M-23,-21 C-24,-34 -12,-42 1,-41 C14,-40 21,-31 22,-24 L27,-21 L22,-17 C20,-6 10,0 -1,0 C-14,0 -22,-9 -23,-21Z', '#7db83f') + F('M-6,-2 C8,-1 19,-8 21,-19 C15,-10 5,-6 -10,-7Z', '#5f9a2c') + L('M-14,-28 C-11,-33 -6,-35 -1,-35.6', '#c9e88f', 3))
    + G('translate(23,0)', E(0, -17, 18, 17, '#7db83f') + E(0, -17, 14.4, 13.4, '#eef7c9', 0) + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => G(`translate(0,-17) rotate(${a})`, F('M0,-2 L3.6,-10 Q0,-13 -3.6,-10Z', '#b5d957'))).join('')),
  banana: () => G('translate(3,-13) rotate(-9)', banana('#eeb928')) + banana('#fbd548'),
  mango: () => P('M-34,-20 C-38,-38 -18,-52 4,-50 C26,-48 38,-34 35,-19 C32,-5 14,1 -4,0 C-20,-1 -31,-8 -34,-20Z', '#f8bf3a') + F('M-22,-6 C0,4 30,-1 34,-20 C26,-10 8,-6 -10,-9Z', '#e69a22') + F('M-31,-30 C-26,-42 -12,-49 2,-49 C-8,-44 -20,-38 -26,-24Z', '#f2894b') + L('M4,-50 C5,-55 8,-58 11,-60', INK, 5.4) + L('M4,-50 C5,-55 8,-58 11,-60', '#8a5a2b', 2.6) + P('M9,-56 C18,-68 34,-66 40,-57 C30,-50 18,-49 9,-56Z', '#5aa347', 2) + L('M13,-57 C22,-59 30,-59 36,-57.5', '#3a7a35', 1.5) + L('M10,-40 C18,-38 24,-34 26,-28', '#fff0b4', 3),
  table: () => P('M-46,-60 h7 V-8 h-7z M39,-60 h7 V-8 h-7z', '#8f5a2c') + P('M-56,-60 h10 V0 h-10z M46,-60 h10 V0 h-10z', '#b87a42') + P('M-56,-82 L56,-82 L66,-68 L-66,-68Z', '#dca468') + P('M-66,-68 H66 V-58 H-66Z', '#b87a42') + L('M-44,-77 H-10 M6,-73 H40', '#c48c50', 2),
  chair: () => P('M-22,-46 h6 V-6 h-6z M16,-46 h6 V-6 h-6z', '#a14a35') + P('M-25,-98 h8 V-42 h-8z M17,-98 h8 V-42 h-8z', '#d56a4c') + P('M-19,-94 C-8,-98 8,-98 19,-94 V-80 C8,-84 -8,-84 -19,-80Z', '#e98163') + P('M-19,-73 C-8,-77 8,-77 19,-73 V-62 C8,-66 -8,-66 -19,-62Z', '#e98163') + P('M-25,-50 L25,-50 L30,-40 L-30,-40Z', '#f0977a') + P('M-30,-40 H30 V-33 H-30Z', '#d56a4c') + P('M-29,-33 h8 V0 h-8z M21,-33 h8 V0 h-8z', '#d56a4c'),
  bed: () => P('M-78,-104 Q-78,-110 -72,-110 H-68 Q-62,-110 -62,-104 V0 H-72 V-10 H-78Z', '#b87a42') + P('M66,-76 Q66,-81 71,-81 H73 Q78,-81 78,-76 V0 H69 V-10 H66Z', '#b87a42') + G('translate(0,-17)', P('M-62,-30 H66 V-19 H-62Z', '#a06632') + P('M-62,-50 H60 Q66,-50 66,-44 V-30 H-62Z', '#fdf6e6') + P('M-26,-53 C0,-56 40,-55 62,-52 Q68,-51 68,-45 V-24 C40,-20 0,-20 -26,-24 C-22,-34 -22,-44 -26,-53Z', '#5f86c9') + F('M-20,-26 C0,-22 42,-22 67,-26 V-33 C42,-29 6,-29 -20,-32Z', '#466aa9') + L('M-12,-52 C-9,-44 -9,-36 -12,-28', '#8fb0e6', 3) + L('M16,-53 C19,-45 19,-36 16,-28 M44,-52 C47,-44 47,-36 44,-28', '#8fb0e6', 3)),
  pillow: () => P('M-22,-20 C-27,-25 -20,-28 -15,-24 C-5,-27 5,-27 15,-24 C20,-28 27,-25 22,-20 C25,-13 25,-10 22,-4 C26,1 20,3 15,-1 C5,1 -5,1 -15,-1 C-20,3 -26,1 -22,-4 C-25,-10 -25,-13 -22,-20Z', '#fff7f2') + F('M-14,-2 C-4,0 8,0 16,-2 C21,-5 22,-9 21,-14 C16,-7 4,-5 -14,-6Z', '#efd9d2') + L('M-13,-17 C-9,-19 -4,-19.6 0,-19.6', '#fff', 2.4),
  fan: () => P('M-5,-60 h10 V-8 h-10z', '#e9edf0') + P('M-24,0 C-24,-9 -12,-11 0,-11 C12,-11 24,-9 24,0Z', '#5aa7a0') + E(0, -78, 29, 29, '#eef6f8') + [0, 120, 240].map((a) => G(`translate(0,-78) rotate(${a + 14})`, P('M0,-3 C-15,-8 -14,-23 -3,-24 C6,-24 8,-10 3,-3Z', '#74c3bb', 1.8))).join('') + [22, 15].map((r) => `<circle cx="0" cy="-78" r="${r}" fill="none" stroke="${INK}" stroke-width="1" opacity=".45"/>`).join('') + [0, 30, 60, 90, 120, 150].map((a) => G(`translate(0,-78) rotate(${a})`, `<path d="M0,-28 V28" stroke="${INK}" stroke-width="1" opacity=".45"/>`)).join('') + E(0, -78, 6, 6, '#f5c63c', 2) + E(0, -5, 3, 1.8, '#f5c63c', 1.4),
  tv: () => P('M-8,-10 h16 l4,10 h-24z', '#55525c') + P('M-44,-58 Q-44,-62 -40,-62 H40 Q44,-62 44,-58 V-12 Q44,-8 40,-8 H-40 Q-44,-8 -44,-12Z', '#3a3741') + P('M-39,-57 H39 V-13 H-39Z', '#7cc4e8', 1.6) + F('M-38,-22 C-24,-34 -14,-32 -4,-22 C6,-34 22,-38 38,-26 V-14 H-38Z', '#5fae62') + E(22, -46, 6.4, 6.4, '#ffd95c', 0) + F('M-31,-41 h20 a4,4 0 0 0 0,-7.6 a6.5,6.5 0 0 0 -12.5,-1 a4.5,4.5 0 0 0 -7.5,8.6z', '#fff'),
  window: (s) => P('M-40,-80 H40 V-6 H-40Z', '#fdf6e6') + F('M-34,-74 H34 V-12 H-34Z', s.night ? '#1f2c5c' : '#93d3f0')
    + (s.night ? E(16, -56, 9, 9, '#ffe9a8', 0) + E(20, -59, 8, 8, '#1f2c5c', 0) + [[-22, -62], [-12, -36], [24, -28], [-26, -26], [2, -66]].map(([x, y]) => E(x, y, 1.6, 1.6, '#fff', 0)).join('') : E(17, -58, 8, 8, '#ffd95c', 0) + F('M-28,-44 h24 a6,6 0 0 0 0,-9 a9,9 0 0 0 -16,-2 a6.4,6.4 0 0 0 -8,11z', '#fff') + F('M6,-22 h18 a4.6,4.6 0 0 0 0,-7 a7,7 0 0 0 -12,-1.6 a5,5 0 0 0 -6,8.6z', '#fff'))
    + `<path d="M-34,-74 H34 V-12 H-34Z M0,-74 V-12 M-34,-43 H34" fill="none" stroke="${INK}" stroke-width="2.2"/>` + P('M-46,-8 H46 V0 H-46Z', '#e7d7b6'),
  door: (s) => s.state === 'open'
    ? P('M-32,-128 H32 V0 H-32Z', '#fdf6e6') + P('M-26,-122 H26 V0 H-26Z', '#4b3a4e', 2) + F('M-26,-34 H26 V-1 H-26Z', '#6a5470') + F('M-6,-122 H26 V-34 H-6Z', '#ffdf93') + P('M-26,-122 L6,-112 V10 L-26,0Z', '#4f97a0') + P('M-20,-108 L0,-102 V-64 L-20,-68Z M-20,-54 L0,-51 V-10 L-20,-14Z', '#6db3ba', 1.6) + E(1.4, -52, 2.8, 3.4, '#f5c63c', 1.6)
    : P('M-32,-128 H32 V0 H-32Z', '#fdf6e6') + P('M-26,-122 H26 V0 H-26Z', '#4f97a0', 2) + P('M-18,-114 H18 V-70 H-18Z M-18,-56 H18 V-10 H-18Z', '#6db3ba', 1.8) + E(20.5, -60, 3.4, 3.4, '#f5c63c', 1.8),
  fridge: () => P('M-30,-126 Q-30,-132 -24,-132 H24 Q30,-132 30,-126 V-4 H-30Z', '#bfe3dc') + F('M18,-131 H24 Q29,-131 29,-126 V-5 H18Z', '#98cac1') + P('M-24,-4 h10 V0 h-10z M14,-4 h10 V0 h-10z', '#55525c', 1.8) + L('M-30,-86 H30') + P('M-24,-112 h5 V-96 h-5z M-24,-76 h5 V-44 h-5z', '#f4f7f8', 1.8) + P('M-6,-120 h14 v11 h-14z', '#fff6c9', 1.6) + L('M-3,-116.5 H5 M-3,-113 H3', '#c98a3a', 1.4) + E(9, -70, 3, 3, '#e4574a', 1.4),
  book: () => P('M-21,-6 L-21,-50 Q-21,-56 -15,-56 H20 V-10 H-14 Q-21,-10 -21,-5 Q-21,0 -14,0 H20 V-3', '#d2503f') + P('M-14,-10 H20 V-1 H-14 Q-19,-1.5 -19,-5.6 Q-19,-10 -14,-10Z', '#fdf6e6', 1.8) + L('M-12,-5.5 H19', '#cfc3a6', 1.6) + L('M-13.5,-54 V-12', '#9f3529', 2.2) + P('M-7,-46 H14 V-31 H-7Z', '#ffe9b0', 1.6) + L('M-2,-41 H9 M-2,-36.5 H6', '#8a6a2a', 1.8),
  flowers: () => L('M-10,-38 L-2,-8 M0,-46 L0,-8 M11,-38 L3,-8', INK, 6) + L('M-10,-38 L-2,-8 M0,-46 L0,-8 M11,-38 L3,-8', '#5aa347', 3) + P('M-9,-20 C-20,-22 -22,-30 -21,-34 C-13,-34 -8,-28 -6,-20Z', '#6cb552', 1.8) + P('M9,-20 C20,-22 22,-30 21,-34 C13,-34 8,-28 6,-20Z', '#6cb552', 1.8) + flower(-15, -45, '#f29ab8') + flower(15, -45, '#f7f2ff') + flower(0, -58, '#e9574c') + P('M-15,-22 L15,-22 L7,0 L-7,0Z', '#fdf0cf') + P('M-10,-13 C-4,-9 4,-9 10,-13 L8.6,-8 C4,-5.6 -4,-5.6 -8.6,-8Z', '#5f86c9', 1.6),
  gift: () => P('M-24,-36 H24 V0 H-24Z', '#7b6bd0') + F('M14,-35 H23 V-1 H14Z', '#5c4db0') + P('M-28,-46 H28 V-34 H-28Z', '#8f80e0') + P('M-6,-46 H6 V0 H-6Z', '#ffd95c', 2) + P('M0,-46 C-6,-62 -24,-62 -22,-53 C-21,-47 -8,-46 0,-46Z', '#ffd95c', 2) + P('M0,-46 C6,-62 24,-62 22,-53 C21,-47 8,-46 0,-46Z', '#ffd95c', 2) + E(0, -47, 4.6, 4, '#f0b93a', 1.8),
  umbrella: () => L('M0,-74 V-8 C0,1 -13,1 -13,-7', INK, 7) + L('M0,-74 V-8 C0,1 -13,1 -13,-7', '#c98a4b', 3.6) + P('M-42,-40 C-40,-66 -20,-80 0,-80 C20,-80 40,-66 42,-40 C36,-46 26,-46 21,-40 C15,-46 6,-46 0,-40 C-6,-46 -15,-46 -21,-40 C-26,-46 -36,-46 -42,-40Z', '#e4574a') + P('M0,-80 C-14,-72 -20,-56 -21,-40 C-15,-46 -6,-46 0,-40 C6,-46 15,-46 21,-40 C20,-56 14,-72 0,-80Z', '#fdf0cf', 2) + L('M0,-80 V-86', INK, 3.4) + L('M-34,-52 C-31,-61 -25,-67 -19,-71', '#f6a59b', 2.6),
  hat: () => P('M-38,-8 C-38,-15 -18,-18 0,-18 C18,-18 38,-15 38,-8 C38,-1 18,1 0,1 C-18,1 -38,-1 -38,-8Z', '#f2cf7c') + F('M-34,-5 C-20,1 20,1 34,-5 C20,-3 -20,-3 -34,-5Z', '#d6ab4e') + P('M-20,-12 C-21,-34 -12,-40 0,-37 C12,-40 21,-34 20,-12 C8,-7 -8,-7 -20,-12Z', '#f6d98f') + P('M-20.5,-19 C-8,-14 8,-14 20.5,-19 L20,-11.5 C8,-6.6 -8,-6.6 -20,-11.5Z', '#d2503f', 2) + L('M-12,-30 C-11,-33 -8,-35 -5,-35', '#fff3cf', 2.6),
  shoes: (s) => { const [a, b] = CLOTH[s.color ?? 'white']; return G('translate(-9,-9)', shoe(b, '#d9d2c0')) + G('translate(6,0)', shoe(a, '#fdfaf2')); },
  bag: () => P('M-25,-56 L-20,-61 L-15,-56 L-10,-61 L-5,-56 L0,-61 L5,-56 L10,-61 L15,-56 L20,-61 L25,-56 V-3 Q25,0 22,0 H-22 Q-25,0 -25,-3Z', '#d9a066') + F('M12,-57.5 L15,-54.5 L20,-59.5 L24,-55.5 V-1.2 H15Z', '#b87f48') + L('M12,-56 L15,-1.5', '#a06a38', 1.8) + L('M-24,-14 C-14,-12 4,-12 14,-14', '#b87f48', 2) + L('M-18,-52 V-24', '#f0c693', 2.6) + P('M-6,-22 C-15,-26 -14,-38 -4,-43 C6,-38 6,-27 -6,-22Z', '#6cb552', 1.8) + L('M-5,-36 L-6,-19', '#3a7a35', 1.8),
  shirt: (s) => { const [a, b] = CLOTH[s.color ?? 'white']; return L('M0,-62 C0,-70 7,-68 6,-73 C5,-77 -1,-77 -2,-73', INK, 2.4) + P('M-13,-62 L-34,-50 L-26,-33 L-19,-37 V0 H19 V-37 L26,-33 L34,-50 L13,-62 C9,-54 -9,-54 -13,-62Z', a) + F('M11,-1 H18 V-37 L25,-34.5 L29,-41 L20,-45 L12,-36Z', b) + L('M-13,-62 C-9,-52 9,-52 13,-62', INK, 2.2) + L('M-19,-37 L-17,-44 M19,-37 L17,-44', INK, 2); },
  bowlFront: () => P('M-46,-42 A46,13.5 0 0 0 46,-42 C45,-16 29,-5 18,-5 L-18,-5 C-29,-5 -45,-16 -46,-42Z', '#fdfaf2') + F('M16,-6.3 C31,-7 44,-18 44.5,-38 L37,-33 C35,-20 26,-11 10,-6.3Z', '#e2d9c6') + L('M-42,-26 C-30,-15 30,-15 42,-26', '#3f74c4', 3.4) + [-24, -8, 8, 24].map((x) => E(x, -12 - Math.abs(x) * .12, 2.2, 2.2, '#e4574a', 0)).join(''),
  basketBack: () => P('M-38,-36 C-36,-86 36,-86 38,-36 L32,-36 C30,-76 -30,-76 -32,-36Z', '#c98a4b') + E(0, -38, 39, 10, '#7b4d22'),
  basketFront: () => P('M-39,-38 C-36,-28 36,-28 39,-38 L32,-4 Q31,0 26,0 L-26,0 Q-31,0 -32,-4Z', '#dca35c') + ['M-36,-25 C-20,-17 20,-17 36,-25', 'M-34,-14 C-18,-7 18,-7 34,-14'].map((d) => L(d, '#a86d32', 2.2)).join('') + ['M-24,-31 L-21,-1', 'M-9,-29.5 L-8,-1', 'M9,-29.5 L8,-1', 'M24,-31 L21,-1'].map((d) => L(d, '#a86d32', 2.2)).join('') + `<path d="M-39,-38 C-36,-28 36,-28 39,-38 L32,-4 Q31,0 26,0 L-26,0 Q-31,0 -32,-4Z" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`,
  cat: (s) => (s.state === 'sleeping' ? catSleep() : s.state === 'running' ? catRun() : catSit()),
  dog: (s) => (s.state === 'sleeping' ? dogSleep() : s.state === 'running' ? dogRun() : dogSit()),
  man: (s) => somebody('man', s),
  woman: (s) => somebody('woman', s),
  grandmother: (s) => somebody('grandmother', s),
  grandfather: (s) => somebody('grandfather', s),
  bench: () => L('M-34,-2 V-22 M34,-2 V-22', INK, 7) + P('M-44,-30 H44 V-21 H-44Z', '#b87a42') + P('M-42,-42 H42 V-35 H-42Z M-42,-56 H42 V-48 H-42Z', '#b87a42') + L('M-32,-34 V-58 M32,-34 V-58', INK, 4),
  moon: () => G('translate(4,-2)', P('M8,-50 C-30,-48 -36,-4 2,0 C14,1 22,-4 26,-10 C2,-8 -8,-32 8,-50Z', '#fbe28f')),
  cloud: () => cloud('#ffffff', '#dfe8f0'),
  // The rest of it comes down over the whole picture (room.ts).
  rain: () => L('M-26,-20 l-4,13 M-8,-18 l-4,13 M10,-20 l-4,13 M28,-18 l-4,13 M0,-9 l-3,9 M-18,-9 l-3,9 M18,-9 l-3,9', '#4f8fc4', 2.8) + G('translate(0,-22)', cloud('#8d96a1', '#747d88')),
  boxBack: () => shapesOf('box', (i) => BOX_BACK.includes(i)),
  boxFront: () => shapesOf('box', (i) => !BOX_BACK.includes(i)),
  ...fromCards(),
  hotel: () => shapesOf('hotel', (i) => !HOTEL_LUGGAGE.includes(i)),
};

/**
 * What takes the color somebody says of a thing, as its own colors, which its drawing has until then: the main ones, the
 * shades and the lights. Eyes, skin, a screen, a ribbon and green leaves stay as they are. A bed is all of it. A person's
 * colors are their clothes' (people.ts). What isn't here is drawn in its color already.
 */
const PAINTED: Partial<Record<PartId, readonly [main: readonly string[], shade?: readonly string[], light?: readonly string[]]>> = {
  table: [['#b87a42'], ['#8f5a2c', '#c48c50'], ['#dca468']],
  chair: [['#d56a4c'], ['#a14a35'], ['#e98163', '#f0977a']],
  bed: [['#5f86c9'], ['#466aa9', '#b87a42', '#a06632'], ['#8fb0e6']],
  pillow: [['#fff7f2'], ['#efd9d2']],
  door: [['#4f97a0'], ['#6db3ba']],
  fridge: [['#bfe3dc'], ['#98cac1']],
  fan: [['#74c3bb', '#5aa7a0']],
  tv: [['#3a3741'], ['#55525c']],
  window: [['#fdf6e6'], ['#e7d7b6']],
  cat: [['#f0a04b'], ['#d27a2a']],
  dog: [['#fbf1e0'], ['#9b6238', '#774626']],
  basketBack: [['#c98a4b'], ['#7b4d22']],
  basketFront: [['#dca35c'], ['#a86d32']],
  bowl: [['#fdfaf2'], ['#e2d9c6', '#e6ddca']],
  bowlFront: [['#fdfaf2'], ['#e2d9c6']],
  plate: [['#fbfcfd', '#eaf1f6'], ['#dfe9f2']],
  noodles: [['#ffe39a'], ['#cf9632']],
  egg: [['#efb98a', '#f7b52c'], ['#d8986a']],
  shrimp: [['#fa9a80', '#f58268'], ['#f0644a', '#e4614a', '#d94f3a'], ['#ffb29e', '#ffd6c9']],
  lime: [['#7db83f'], ['#5f9a2c'], ['#c9e88f', '#b5d957']],
  banana: [['#fbd548'], ['#eeb928', '#dfa51f'], ['#fff0ac']],
  mango: [['#f8bf3a'], ['#e69a22', '#f2894b'], ['#fff0b4']],
  glass: [['#dff1f7'], ['#bcdfec', '#a9d2e2'], ['#f4fbfd']],
  book: [['#d2503f'], ['#9f3529']],
  flowers: [['#f29ab8', '#f7f2ff', '#e9574c']],
  gift: [['#7b6bd0'], ['#5c4db0'], ['#8f80e0']],
  umbrella: [['#e4574a'], [], ['#f6a59b']],
  hat: [['#f2cf7c', '#f6d98f'], ['#d6ab4e'], ['#fff3cf']],
  bag: [['#d9a066'], ['#b87f48', '#a06a38'], ['#f0c693']],
  sofa: [['#4f86c9'], ['#386aa8'], ['#6fa3de', '#a9c6f0']],
  closet: [['#c98a4b'], ['#a86d38', '#5e3c22'], ['#e0a968']],
  washer: [['#f1f6f9'], ['#cddae3']],
  lamp: [['#fbd35c'], ['#e8ae2e'], ['#fff6cf']],
  clock: [['#4f86c9']],
  mirror: [['#e8ae2e'], [], ['#fff0bd']],
  painting: [['#d99a3a']],
  boxBack: [[], ['#8a5a2b', '#cf9553'], ['#edc68c']],
  boxFront: [['#dba866'], ['#b97f40', '#cf9553'], ['#edc68c']],
  rabbit: [['#fdf6ea'], ['#b9a08a', '#8d745c']],
  chicken: [['#fbf3e2'], ['#dfd0b4', '#e6d3b0', '#b99a6c']],
  pig: [['#f7b3c2'], ['#e58aa0']],
  monkey: [['#9a623a']],
  elephant: [['#9fb0c2'], ['#7b8da1']],
  turtle: [['#8cc36a'], ['#5f9a48', '#b87a42', '#8a5628'], ['#d9a05c', '#e8c88a']],
  mouse: [['#b3b0b8'], ['#8f8b96'], ['#e6e4ea']],
  apple: [['#e4493c'], ['#b8322c'], ['#f9a99c']],
  watermelon: [['#3f8a42', '#ee4f58'], ['#26622f', '#cf3540'], ['#f7747b', '#e9f3c8']],
  pineapple: [['#f5b52e'], ['#d98c14', '#9b5f12']],
  cake: [['#ef8fae', '#fff7ea'], ['#d3618a'], ['#f3cf8a']],
  coffee: [['#fbfcfd', '#fdfaf2'], ['#dfe6ee', '#e2d9c6']],
  milk: [['#fffdf6', '#fffefa'], ['#ddd8ca', '#e2e6ea']],
  backpack: [['#4f86c9'], ['#386aa8'], ['#a9c6f0']],
  ball: [['#e4574a', '#4f86c9'], ['#5cb052'], ['#fbc93a']],
  doll: [['#8a6fd0', '#e07a2a'], ['#b8561a']],
  newspaper: [['#faf6ec'], ['#d5cdba']],
  computer: [['#cfd8e0', '#b9c5cf'], ['#a9b4bf', '#7f8b98']],
  armchair: [['#e4814a'], ['#c4652f'], ['#f2a271', '#f9c9a8']],
  shelf: [['#c98a4b'], ['#a86d38']],
  stove: [['#e8f1f6'], ['#cfd8e0', '#c7d6e0']],
  trashcan: [['#8fa1b3'], ['#6a7d90'], ['#a9b9c8']],
  ladder: [['#c98a4b'], [], ['#e0a968']],
  broom: [['#fbd35c'], ['#c98f1f']],
  pot: [['#5f86c9'], ['#466aa9'], ['#7ea2dc', '#a9c4ee', '#c3d6f4']],
  bottle: [['#a9e0d8'], ['#6fbcb2'], ['#f0fffc']],
  towel: [['#5cc0b0'], ['#2f8f84', '#3f9a8c']],
  alarmclock: [['#e4574a'], ['#bf4036']],
  oranges: [['#f59a2a'], ['#d97a14'], ['#f9b24a', '#ffd9a0']],
  tomato: [['#e8402f'], ['#b92c22'], ['#f9a99c']],
  corn: [['#fbc52f', '#ffd84a'], ['#e0a01c']],
  grapes: [['#8a4fa8'], ['#6a3488'], ['#d3a8e6']],
  bread: [['#c9823f'], ['#8f5522'], ['#e0a566']],
  icecream: [['#f7a8c0'], ['#e07a9c'], ['#fff3d6', '#fdd8e2']],
  durian: [['#9bb04a'], ['#8a6a3a'], ['#b7c95e']],
  beer: [['#f7b32b'], ['#d98c14'], ['#ffd977']],
  suitcase: [['#5cc0b0'], ['#3f9a8c'], ['#c5eee6']],
  telephone: [['#e4574a'], ['#d2453a', '#bf4036', '#b5362c'], ['#f39a8e']],
  violin: [['#c9632c'], ['#a04a1c', '#8a4a24']],
  wallet: [['#9a5b34'], ['#7a4424'], ['#b87447', '#cf9a6e']],
  tiger: [['#f2953c']],
  snake: [['#6cb552'], ['#3f8a42']],
  bear: [['#9a623a'], ['#7a4a2a']],
  car: [['#e4574a'], ['#bf4036']],
  bus: [['#e4574a'], ['#bf4036']],
  taxi: [['#fbc52f'], ['#3f9a5a']],
  motorbike: [['#e4574a'], ['#bf4036']],
  bicycle: [['#e4574a']],
  tuktuk: [['#3f74c4'], ['#2b5596']],
  house: [['#fdf0cf'], ['#e6d3a4']],
  store: [['#f3d9a8'], ['#dcbb80']],
  school: [['#e08a5a'], ['#a8482f'], ['#f2ab78']],
  hotel: [['#f4cf96'], ['#d9ab6a']],
  tree: [['#5cb052'], ['#3f8a42'], ['#9bd68a']],
  bench: [['#b87a42']],
  cow: [['#fdfaf2'], ['#ddd5c4']],
  horse: [['#b8733a'], ['#8e5426', '#965a2a']],
  goat: [['#f4eee2'], ['#cfc5b2'], ['#e6dccb']],
  duck: [['#b98a5e', '#2f8a5c'], ['#8a5f38', '#1f6a45'], ['#e3cba4']],
  dolphin: [['#5f9fd0'], ['#4f86b8']],
  cloud: [['#ffffff'], ['#dfe8f0']],
  sun: [['#ffd84a', '#ffc93c'], ['#f59a2a'], ['#f9bb30', '#fff3b8']],
  moon: [['#fbe28f']],
};

/** A drawing in the color said of it. Every one of its own colors is looked up once, so a new color can't be taken for an old one. */
function painted(id: PartId, body: string, color: Color): string {
  const to = new Map((PAINTED[id] ?? []).flatMap((own, i) => (own ?? []).map((c) => [c, CLOTH[color][i]!] as const)));
  return to.size ? body.replace(/#[0-9a-f]{6}/g, (c) => to.get(c) ?? c) : body;
}

export const PARTS = Object.fromEntries(Object.entries(DRAWN).map(([id, draw]): [string, Drawing] => [id, (s) => (s.color ? painted(id as PartId, draw(s), s.color) : draw(s))])) as Record<PartId, Drawing>;

/** Flat underneath, its bottom on 0. */
function cloud(main: string, shade: string): string { return P('M-34,0 C-50,0 -50,-22 -34,-22 C-32,-40 -6,-44 0,-29 C10,-40 32,-32 29,-19 C46,-20 46,0 31,0Z', main) + F('M-32,-2 H31 C40,-3 41,-10 37,-14 C30,-6 -14,-5 -42,-8 C-40,-4 -37,-2 -32,-2Z', shade); }
function flower(x: number, y: number, c: string): string { return G(`translate(${x},${y})`, [0, 72, 144, 216, 288].map((a) => G(`rotate(${a})`, E(0, -7, 5.4, 6.4, c, 1.8))).join('') + E(0, 0, 4.6, 4.6, '#f7b52c', 1.8)); }
function shoe(a: string, sole: string): string { return P('M-22,-22 C-14,-19 -8,-20 -4,-24 C2,-16 12,-13 22,-11 C27,-9 27,-6 26,-4 H-23 C-25,-10 -24,-17 -22,-22Z', a) + P('M-24,-5 H27 Q28,0 23,0 H-20 Q-25,0 -24,-5Z', sole, 2) + L('M-1,-20 L-5,-15 M5,-16.5 L1,-11.5 M11,-14 L7,-9', '#fff', 2.4); }
function banana(c: string): string { return P('M-38,-36 C-40,-8 -4,10 34,-8 C40,-11 40,-18 34,-18 C10,-10 -14,-18 -26,-40 L-27,-48 L-35,-47Z', c) + F('M-35,-22 C-26,-2 8,8 35,-9 C24,-9 -8,-3 -30,-26Z', '#dfa51f') + P('M-27,-48 L-35,-47 L-36,-41 L-26,-42Z', '#8a5a2b', 1.8) + P('M34,-8 C40,-11 40,-18 34,-18 C32,-15 32,-11 34,-8Z', '#6b4523', 1.6) + L('M-29,-30 C-18,-16 0,-10 18,-11', '#fff0ac', 2.2); }
function bowl(): string {
  return P('M-17,-7 L-15,0 L15,0 L17,-7Z', '#e6ddca') + P('M-46,-42 C-45,-16 -29,-5 -18,-5 L18,-5 C29,-5 45,-16 46,-42Z', '#fdfaf2') + F('M16,-6.3 C31,-7 44,-18 45,-40 L37,-37 C35,-22 26,-12 10,-6.3Z', '#e2d9c6') + L('M-43,-27 C-30,-15 30,-15 43,-27', '#3f74c4', 3.4) + [-24, -8, 8, 24].map((x) => E(x, -12 - Math.abs(x) * .12, 2.2, 2.2, '#e4574a', 0)).join('')
    + E(0, -42, 46, 13.5, '#fdfaf2') + E(0, -41, 39.5, 10.2, '#e6ddca', 1.8);
}
// Long strands heaped above the rim and running down over it, so it can't be taken for soup or a stew.
/** `on`: what's on them. `plain`: without the green onion, which could be taken for chili where that's the point. */
export function noodleBowl({ on = 'pork', plain = false }: { on?: 'pork' | 'shrimp'; plain?: boolean } = {}): string {
  const N = '#ffe39a', D = '#cf9632';
  const back = E(0, -42, 46, 13.5, '#fdfaf2') + E(0, -41, 39.5, 10.2, '#c9793a', 1.8);
  const body = P('M-17,-7 L-15,0 L15,0 L17,-7Z', '#e6ddca') + PARTS.bowlFront({});
  const heap = P('M-36,-40 C-37,-50 -31,-54 -27,-58 C-20,-68 -6,-70 2,-67 C12,-71 24,-66 27,-58 C33,-54 37,-49 36,-40 C28,-33 -28,-33 -36,-40Z', N);
  // Each hanging strand: its outline only below the heap, its color from well inside it.
  const hang = [['M-29,-39 C-31,-33 -31,-28 -30,-20', 'M-29,-46 C-31,-36 -31,-28 -30,-20'], ['M-21,-37 C-23,-30 -23,-22 -22,-12.5', 'M-21,-46 C-23,-33 -23,-22 -22,-12.5'], ['M-13,-36 C-15,-30 -15,-26 -14,-19', 'M-13,-46 C-15,-34 -15,-26 -14,-19']];
  const strands = hang.map(([o]) => L(o, INK, 9.4)).join('') + hang.map(([, i]) => L(i, N, 5)).join('');
  const lines = ['M-33,-41 C-33,-54 -20,-63 -5,-62 C3,-61 8,-57 9,-52', 'M-25,-40 C-26,-51 -15,-57 -5,-56 C0,-55.5 3,-53 3.5,-49', 'M-17,-40 C-17,-47 -11,-51 -5,-50 C-2.5,-49.5 -1,-48 -1,-46', 'M-9,-38 C-9,-41 -7,-43.5 -4,-44', 'M4,-63 C15,-65 23,-60 25,-53', 'M12,-59 C17,-58.5 20,-56 21,-52', 'M4,-39 C10,-41 14,-45 15,-49', 'M-3,-38.5 C4,-41 8,-44 9.5,-48', 'M31,-42 C31,-46 30,-49 28,-51'].map((d) => L(d, D, 2)).join('');
  const main = on === 'shrimp' ? G('translate(20,-36) scale(.46)', shrimp()) : P('M10,-48 C15,-56 32,-54 34,-46 C29,-40 15,-41 10,-48Z', '#d98a78', 1.8) + P('M17,-42 C23,-48 37,-44 37,-37 C31,-32.5 19,-35 17,-42Z', '#e7a18f', 1.8);
  const onion = plain ? '' : [[-12, -60], [1, -58], [-20, -52], [17, -62]].map(([x, y]) => E(x, y, 3, 2.1, '#5fae43', 1)).join('');
  return back + body + heap + strands + lines + main + onion;
}
function shrimp(): string {
  // Circles along an arc: all the outlines first, then all the fills, so they read as one body.
  const seg = [[20, -11, 6], [9, -8.5, 8.5], [-4, -10, 10.5], [-16, -17, 12], [-22, -29, 12.5], [-19, -42, 12.5], [-8, -51, 12.5], [6, -53, 12]];
  const tail = P('M20,-15 L38,-22 L36,-11 L39,-1 L20,-7Z', '#f0644a', 2.2) + L('M25,-12 L35,-16 M25,-10 L35,-5', '#ffb29e', 1.6);
  return tail + L('M14,-60 C26,-72 36,-66 40,-56 M14,-58 C24,-64 30,-58 32,-48', INK, 1.8) + P('M10,-63 L30,-58 L14,-45Z', '#f58268', 2.2)
    + seg.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r + 1.3}" fill="${INK}"/>`).join('') + seg.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r - 1}" fill="#fa9a80"/>`).join('')
    + L('M4,-16 L3,-1.5 M-9,-19 L-13,-2 M-14,-27 L-28,-21 M-12,-35 L-33,-35 M-10,-42 L-26,-52', '#e4614a', 2.4) + L('M-22,-44 C-18,-54 -10,-58 -2,-59', '#ffd6c9', 3)
    + ['M4,-38 L2,-28', 'M-2,-34 L-3,-25', 'M9,-41 L10,-31'].map((d) => L(d, '#d94f3a', 2)).join('') + E(12, -55, 2.8, 2.8, INK, 0) + E(12.8, -56, .9, .9, '#fff', 0);
}
/**
 * An animal sitting, turned a little to the left, up to its neck: the back leg folded behind the front ones, with its paw
 * forward. From straight in front, the back legs looked like knees beside the front ones.
 */
export function sitting(fur: string, paw: string, marks: string, onLeg: string, chest: string): string {
  const sock = (x: number) => G(`translate(${x},0)`, F('M-4.7,-5.8 H5 C6,-2.4 5.4,.2 3,.2 H-5 C-8.6,.2 -8.4,-4.6 -4.7,-5.8Z', paw));
  return P('M-10,-42 C-22,-34 -22,-20 -19.6,-6 C-24,-5 -24.6,1.2 -19.6,1.2 H-11 C-8,1.2 -8,-2 -8.6,-6 L-4,-20Z', fur, 2.2) + sock(-14.4)
    + P('M-12,-38 C-14,-28 -10,-14 -4,-6 C0,-1 4,0 8,0 H22 C34,-1 35,-15 30,-25 C25,-35 12,-43 0,-43Z', fur) + marks
    + P('M15,-6.4 C9,-7 5.6,-5 5.6,-2.4 C5.6,1.2 8,1.2 11,1.2 H25 C29,1.2 30,-1 29,-3Z', paw, 2.2) + F('M13,-6.4 C7,-16 13,-26 22,-24.6 C31,-22 33,-9 28,-3.4 C25,-1.6 18,-2.4 15,-5.4Z', fur) + L('M14.4,-6.4 C7,-15 12,-26 22,-25', INK, 2.2) + onLeg
    + F('M-12,-30 C-10.6,-20 -9.6,-12 -9.4,-6 C-13.6,-5 -14,1.2 -9,1.2 H-.6 C2.6,1.2 2.6,-2 2,-6 C1.6,-14 3,-22 6,-28Z', fur) + sock(-3.9)
    + L('M-10.6,-19 C-9.8,-14 -9.4,-10 -9.4,-6 C-13.6,-5 -14,1.2 -9,1.2 H-.6 C2.6,1.2 2.6,-2 2,-6 C1.8,-11 2.2,-16 3.6,-20', INK, 2.2) + chest;
}
// ---- the cat ----
const cO = '#f0a04b', cD = '#d27a2a', cW = '#fff6e6';
function catFace(shut: boolean): string {
  return P('M-17,-9 L-17,-25 L-5,-15Z', cO, 2.2) + P('M17,-9 L17,-25 L5,-15Z', cO, 2.2) + F('M-14.5,-13 L-14.5,-20.5 L-8.5,-15.5Z M14.5,-13 L14.5,-20.5 L8.5,-15.5Z', '#f3b6a8')
    + E(0, 0, 20, 16.5, cO) + F('M0,1 C8,1 13,6 11,11 C7,15.5 -7,15.5 -11,11 C-13,6 -8,1 0,1Z', cW) + L('M0,-15 V-9 M-6,-14 L-5,-9.5 M6,-14 L5,-9.5', cD, 2.4) + L('M-19,-1 L-14,-.5 M-18,5 L-14,4 M19,-1 L14,-.5 M18,5 L14,4', cD, 2.2)
    + (shut ? L('M-11,-1 C-9.5,1.8 -5.5,1.8 -4,-1 M4,-1 C5.5,1.8 9.5,1.8 11,-1', INK, 2.2) : E(-7.5, -1.5, 2.7, 3.5, INK, 0) + E(7.5, -1.5, 2.7, 3.5, INK, 0) + E(-6.6, -2.9, 1, 1.2, '#fff', 0) + E(8.4, -2.9, 1, 1.2, '#fff', 0))
    + F('M-2.6,3.8 H2.6 L0,6.8Z', '#e0705e') + L('M0,6.8 C0,9.5 -4.5,10 -5.5,7.8 M0,6.8 C0,9.5 4.5,10 5.5,7.8', INK, 1.7);
}
function catSit(): string {
  const t = 'M26,-5 C44,-1 47,-22 37,-32';
  return G('translate(-10,0)', L(t, INK, 11) + L(t, cO, 6.6) + L('M40,-28.6 L37,-32', cW, 6.6)
    + sitting(cO, cW, L('M13,-38.2 L11,-33 M20.4,-33.8 L17.4,-29.4', cD, 2.4), L('M29.4,-18.4 L24.6,-17 M30.4,-11.4 L25.4,-11.2', cD, 2.4), F('M-6,-34 C0,-34 3,-28 1.6,-22 C-1,-18 -9,-18 -12,-22 C-14.6,-28 -12,-34 -6,-34Z', cW)) + G('translate(-6,-45)', catFace(false)));
}
function catSleep(): string {
  const t = 'M29,-7 C24,3 2,3 -8,-1';
  return P('M-26,0 C-34,-14 -18,-31 4,-31 C26,-31 36,-18 34,-9 C33,-2 26,0 18,0Z', cO) + L('M2,-30 L4,-23 M12,-29.5 L12.5,-22.5 M21,-26.5 L19.5,-20 M28,-21 L24.5,-16', cD, 2.6) + L(t, INK, 10.5) + L(t, cO, 6.2) + L('M-3,.6 L-8,-1', cW, 6.2)
    + G('translate(-18,-15) rotate(-7) scale(.92)', catFace(true)) + zzz(4, -38);
}
function catRun(): string {
  const t = 'M28,-28 C42,-28 40,-46 50,-46';
  const leg = (d: string, paw: string) => L(d, INK, 10) + L(d, cO, 5.8) + L(paw, cW, 5.8);
  return L(t, INK, 10) + L(t, cO, 5.8) + L('M46,-45.6 L50,-46', cW, 5.8) + leg('M-14,-16 C-22,-12 -30,-10 -36,-6', 'M-33.6,-7.2 L-36,-6') + leg('M22,-18 C32,-14 36,-8 44,-5', 'M41.4,-6 L44,-5') + P('M-26,-24 C-20,-36 18,-38 31,-28 C36,-20 30,-11 18,-12 C4,-14 -14,-10 -22,-13 C-28,-16 -28,-20 -26,-24Z', cO) + L('M-2,-34 L0,-27 M8,-34 L9,-27 M17,-33 L17,-26.5', cD, 2.6)
    + leg('M-10,-14 C-14,-8 -20,-4 -26,-2', 'M-23.4,-2.9 L-26,-2') + leg('M26,-16 C28,-10 26,-5 30,-1', 'M28.4,-3 L30,-1') + G('translate(-28,-35) scale(.9)', catFace(false)) + L('M52,-28 H62 M48,-18 H60 M54,-9 H64', '#fff', 2.6);
}
function zzz(x: number, y: number): string { return [[0, 0, 9], [12, -10, 7], [21, -18, 5]].map(([a, b, z]) => { const d = `M${x + a},${y + b - z} h${z} l${-z},${z} h${z}`; return L(d, INK, 4.6) + L(d, '#fff', 2.2); }).join(''); }
// ---- the dog ----
const dW = '#fbf1e0', dB = '#9b6238', dD = '#774626';
function dogFace(shut: boolean): string {
  return E(0, 0, 18.5, 17, dW) + F('M3,-16.5 C14,-17 18.5,-8 17.5,1 C12,4 5,1 4,-5 C3.5,-9 3,-13 3,-16.5Z', dB) + P('M-14,-13 C-25,-16 -30,-2 -26,9 C-23,14 -17,9 -16,1Z', dB, 2.2) + P('M14,-13 C25,-16 30,-2 26,9 C23,14 17,9 16,1Z', dD, 2.2)
    + E(0, 7.5, 11, 8.6, '#fffaf0', 1.8) + P('M-5,3 C-3,1 3,1 5,3 C5,6.5 1.5,8 0,8 C-1.5,8 -5,6.5 -5,3Z', INK, 1) + (shut ? '' : P('M-3.5,11 C-3.5,18 3.5,18 3.5,11Z', '#f08a86', 1.6)) + L('M0,8 V10.5 M-6,10 C-4,12.5 -1.5,12 0,10.5 C1.5,12 4,12.5 6,10', INK, 1.7)
    + (shut ? L('M-11,-3 C-9.5,-.5 -6,-.5 -4.5,-3 M4.5,-3 C6,-.5 9.5,-.5 11,-3', INK, 2.2) : E(-7.5, -4, 2.5, 3, INK, 0) + E(8, -4, 2.5, 3, INK, 0) + E(-6.7, -5.2, .9, 1, '#fff', 0) + E(8.8, -5.2, .9, 1, '#fff', 0));
}
function dogSit(): string {
  const t = 'M27,-6 C37,-8 42,-16 41,-26';
  return G('translate(-6,0)', L(t, INK, 9.6) + L(t, dW, 5.2) + sitting(dW, dW, F('M10,-40.6 C22,-37 31,-27 31.6,-14 C28,-23 18,-27 13,-24 C10,-28 9,-34 10,-40.6Z', dB), '', P('M-19.6,-33 C-12,-26 2,-26 9,-33 L7.6,-26.6 C0,-20.6 -12,-20.6 -18.6,-26.6Z', '#4279b6', 2) + E(-6, -22.4, 3.2, 3.2, '#f5c63c', 1.5))
    + G('translate(-6,-47)', dogFace(false)));
}
function dogSleep(): string {
  const t = 'M31,-10 C40,-10 43,-16 42,-21';
  return L(t, INK, 9) + L(t, dW, 4.8) + P('M-24,0 C-30,-14 -14,-28 8,-28 C28,-28 37,-17 35,-7 C34,-1 28,0 20,0Z', dW) + F('M8,-26.8 C22,-27 31,-20 33,-12 C24,-10 12,-14 8,-26.8Z', dB) + P('M10,0 C10,-8 16,-12 24,-11 C31,-10 34,-4 31,0Z', dW, 2) + P('M-34,0 C-36,-6 -30,-8 -24,-7 L-6,-6 C-2,-5 -2,0 -6,0Z', dW, 2) + G('translate(-19,-16) rotate(-5) scale(.88)', dogFace(true)) + zzz(4, -36);
}
function dogRun(): string {
  const t = 'M30,-28 C38,-32 42,-38 42,-46';
  const leg = (d: string, c = dW) => L(d, INK, 10.5) + L(d, c, 6.2);
  return L(t, INK, 9.6) + L(t, dW, 5.2) + leg('M-14,-17 C-22,-13 -30,-10 -36,-5') + leg('M22,-18 C32,-14 38,-9 45,-6') + P('M-26,-24 C-20,-37 18,-39 32,-29 C37,-21 31,-11 18,-12 C4,-14 -14,-9 -22,-12 C-28,-15 -28,-20 -26,-24Z', dW) + F('M2,-34.6 C16,-36 28,-32 31,-26 C26,-18 10,-20 2,-34.6Z', dB)
    + leg('M-10,-14 C-14,-8 -20,-4 -25,-2') + leg('M26,-16 C29,-10 27,-5 31,-1') + G('translate(-30,-37) scale(.92)', dogFace(false)) + L('M54,-30 H64 M50,-19 H62 M56,-9 H66', '#fff', 2.6);
}
