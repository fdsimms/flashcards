// The one person the verbs and adjectives are about, posed by their joints: always in the same red shirt and jeans, so what
// they're doing is what changes from one card to the next. Someone else in a picture is in teal. What the word is for is
// marked in blue for a verb (`mv`, `go`, props.ts), and what isn't the point is gray (`pale`, kit.ts).
import { E, F, G, INK, L, P } from '../src/reader/picture/ink';
import { both, HAIR, LIGHT, SKIN } from './kit';

export const RED = '#e4574a', REDD = '#bf4036', JEANS = '#37558f', JD = '#27406e', TEAL = '#5cc0b0', TEALD = '#3f9d8f', PAPER = '#fffdf6', MOUTH = '#8d3128', TONGUE = '#f08f86';
const BLUSH = '#ef8f78';

type XY = readonly [number, number];
const pt = (p: XY): string => `${p[0]},${p[1]}`;
/** From a to b, `t` of the way. */
const mid = (a: XY, b: XY, t: number): string => `${(a[0] + (b[0] - a[0]) * t).toFixed(1)},${(a[1] + (b[1] - a[1]) * t).toFixed(1)}`;

export const at = (x: number, y: number, body: string, s = 1, r = 0): string => G(`translate(${x},${y})${r ? ` rotate(${r})` : ''}${s === 1 ? '' : ` scale(${s})`}`, body);
/** The other way round. */
export const flip = (x: number, body: string): string => G(`translate(${x},0) scale(-1,1)`, body);
export const limb = (d: string, c = SKIN, w = 7): string => both(d, w, c);

type Eyes = 'open' | 'shut' | 'happy' | 'wide' | 'half' | 'down' | 'tight' | 'up';
type Mouth = 'smile' | 'flat' | 'frown' | 'open' | 'o' | 'shout' | 'grit' | 'none' | 'big';
/** `brow` tilts their eyebrows: above zero is angry, below it is worried. They have none otherwise. */
export interface Look { eye?: Eyes; mouth?: Mouth; brow?: number; noBlush?: boolean; hair?: string }

const SIDE_EYES: Record<Eyes, string> = {
  open: E(7, 2, 2, 2.6, INK, 0),
  shut: L('M4.4,2 C5.6,4 8.4,4 9.8,2'),
  happy: L('M4.4,3 C5.6,0 8.4,0 9.8,3'),
  wide: E(7.4, 1.6, 3.6, 4, '#fff', 1.6) + E(8.4, 1.8, 1.5, 1.9, INK, 0),
  half: L('M4,.6 H10') + E(7, 2.4, 2, 1.8, INK, 0),
  down: E(7.4, 3.6, 2, 2.2, INK, 0),
  tight: L('M4.6,-.6 L9.4,2 L4.8,4'),
  up: E(8, .2, 2, 2.4, INK, 0),
};
const SIDE_MOUTHS: Record<Mouth, string> = {
  smile: L('M4,8.4 C6,10.6 9,10.4 10.6,8.2'),
  flat: L('M5,9.4 H11'),
  frown: L('M4.6,10.6 C6.4,8 9.6,8 11,10'),
  open: P('M5,7 C8,7.6 10.6,7.2 12.4,6 C13,10.6 7,13 5,7Z', MOUTH, 1.7),
  o: E(10.6, 8.4, 2.2, 2.6, MOUTH, 1.7),
  shout: P('M4.6,8 C7,4 12,3.4 14.6,4.4 C15.4,9 12,14.4 7,13.6 C5,12.6 4.4,10 4.6,8Z', MOUTH, 1.8),
  grit: P('M4,7 L11.6,6.6 L11,11 L4.6,11Z', '#fff', 1.6),
  none: '',
  big: P('M2.4,6 C6,7 10,6.6 13,4.6 C14,12 5,16 2.4,6Z', MOUTH, 1.7),
};
/** Their head from the side, facing right, around its own middle. */
export const head = ({ eye = 'open', mouth = 'smile', brow, noBlush }: Look = {}): string => E(0, 0, 14.6, 14.4, SKIN)
  + P('M-14,4 C-19,-13 -6,-20 5,-17 C13,-15 17,-9 14.6,-4 C7,-8 0,-7 -4,-5 C-4,-1 -5,2 -8,5 C-10,7 -13,7 -14,4Z', HAIR, 2.2) + L('M-7,-11 C-4,-14 0,-14.6 4,-14', LIGHT, 2.2)
  + E(-7, 3, 2.8, 3.6, SKIN, 1.7) + SIDE_EYES[eye] + (brow === undefined ? '' : L(`M4,${-3.4 - brow} L10.4,${-3.4 + brow}`, INK, 2)) + SIDE_MOUTHS[mouth]
  + (noBlush ? '' : E(mouth === 'big' ? 1 : 3.4, 6, 2.4, 1.7, BLUSH, 0));

const shoe = 'M-7,-5 H4 C7,-2 13,-1 14,3 C14,6 12,6 10,6 H-7 C-9,2 -9,-2 -7,-5Z';
/** A shoe from the side, around its ankle. */
export const SHOE = P(shoe, PAPER, 2.2);

type Leg = readonly [XY, XY, number?];
export interface Pose {
  hip?: XY; /** How far they lean on, in degrees, and their head on top of that. */ lean?: number; tilt?: number; look?: Look;
  near?: readonly [XY, XY]; far?: readonly [XY, XY]; legs?: readonly [Leg, Leg];
  shirt?: readonly [string, string]; pants?: readonly [string, string]; shoes?: string; bare?: boolean; noHead?: boolean;
  /** Drawn before the head, and before the near arm. */ before?: string; held?: string;
}
/**
 * From the side, facing right: the hip, then each arm's elbow and hand and each leg's knee and foot (and how the foot is
 * turned), the near one first. An arm left out isn't drawn.
 */
export const side = ({ hip = [0, -43], lean = 0, tilt = 0, look, near, far, legs = [[[hip[0] + 1, -24], [hip[0] - 2, -6]], [[hip[0] + 4, -24], [hip[0] + 6, -6]]], shirt = [RED, REDD], pants = [JEANS, JD], before = '', held = '', noHead, bare, shoes = PAPER }: Pose): string => {
  const r = (lean * Math.PI) / 180, on = (x: number, y: number): XY => [+(hip[0] + x * Math.cos(r) - y * Math.sin(r)).toFixed(1), +(hip[1] + x * Math.sin(r) + y * Math.cos(r)).toFixed(1)];
  const neck = on(3, -50);
  const arm = (s: XY, [elbow, hand]: readonly [XY, XY], c: string): string => limb(`M${pt(s)} L${pt(elbow)} L${pt(hand)}`) + (bare ? '' : limb(`M${pt(s)} L${mid(s, elbow, .5)}`, c, 10));
  const leg = ([knee, foot, turn = 0]: Leg, c: string, s: XY): string => limb(`M${pt(s)} L${pt(knee)} L${pt(foot)}`, c, 10) + (shoes ? at(foot[0], foot[1] + (turn ? 0 : 2), P(shoe, shoes, 2.2), 1, turn) : '');
  return (far ? arm(on(6, -30), far, shirt[0]) : '') + leg(legs[1], pants[1], on(3, -3)) + leg(legs[0], pants[0], on(-1, -3))
    + at(hip[0], hip[1], P('M-5,-42 h11 v10 h-11z', SKIN, 2) + P('M-4,-36 C4,-39 13,-36 13,-29 L12.6,2 H-13.6 C-16,-12 -14,-33 -4,-36Z', bare ? SKIN : shirt[0])
      + (bare ? '' : F('M-5,-34.4 C-11,-30 -13.6,-16 -12.3,.8 H-7 C-9,-12 -9,-26 -5,-34.4Z', shirt[1])), 1, lean)
    + before + (noHead ? '' : at(neck[0], neck[1], head(look), 1, lean * .5 + tilt)) + held + (near ? arm(on(-1, -29), near, shirt[1]) : '');
};
/** Sitting on a chair or a stool. */
export const SIT = { hip: [-14, -38] as XY, legs: [[[12, -39], [14, -6]], [[16, -39], [20, -6]]] as const };

const FRONT_EYES: Record<Eyes, string> = {
  open: E(-4.8, 1.6, 1.8, 2.3, INK, 0) + E(4.8, 1.6, 1.8, 2.3, INK, 0),
  shut: L('M-7,1.6 C-6,3.4 -3.6,3.4 -2.6,1.6 M7,1.6 C6,3.4 3.6,3.4 2.6,1.6', INK, 1.8),
  happy: L('M-7,2.6 C-6,0 -3.6,0 -2.6,2.6 M7,2.6 C6,0 3.6,0 2.6,2.6', INK, 1.8),
  wide: E(-5, 1.4, 3.2, 3.6, '#fff', 1.6) + E(5, 1.4, 3.2, 3.6, '#fff', 1.6) + E(-5, 1.6, 1.3, 1.6, INK, 0) + E(5, 1.6, 1.3, 1.6, INK, 0),
  half: L('M-7.4,.6 H-2.4 M7.4,.6 H2.4', INK, 1.8) + E(-4.8, 2.2, 1.7, 1.6, INK, 0) + E(4.8, 2.2, 1.7, 1.6, INK, 0),
  down: E(-4.8, 3, 1.7, 2, INK, 0) + E(4.8, 3, 1.7, 2, INK, 0),
  tight: L('M-7,0 L-3,2 L-7,4 M7,0 L3,2 L7,4', INK, 1.8),
  up: E(-4.6, .2, 1.8, 2.2, INK, 0) + E(5, .2, 1.8, 2.2, INK, 0),
};
const FRONT_MOUTHS: Record<Mouth, string> = {
  smile: L('M-3.8,6.6 C-1.8,8.8 1.8,8.8 3.8,6.6', INK, 1.8),
  flat: L('M-3,7.4 H3', INK, 1.8),
  frown: L('M-3.6,8.6 C-1.8,6.4 1.8,6.4 3.6,8.6', INK, 1.8),
  open: P('M-4.6,5.6 H4.6 C4.4,11.4 -4.4,11.4 -4.6,5.6Z', MOUTH, 1.6),
  o: E(0, 7.8, 2.2, 2.6, MOUTH, 1.6),
  shout: E(0, 7.6, 4, 4.2, MOUTH, 1.6),
  grit: P('M-4,5.6 H4 V9.6 H-4Z', '#fff', 1.6),
  none: '',
  big: P('M-6.4,4.8 H6.4 C6,12.6 -6,12.6 -6.4,4.8Z', MOUTH, 1.6),
};
/** Their face from the front around its own middle, about 26 across. */
export const face = ({ eye = 'open', mouth = 'smile', brow, noBlush, hair = HAIR }: Look = {}): string => E(-13, 2, 2.6, 3.6, SKIN, 1.8) + E(13, 2, 2.6, 3.6, SKIN, 1.8) + E(0, 0, 12.8, 13, SKIN, 2.2)
  + P('M-13.4,1 C-16,-15 -6,-17.6 0,-17 C6,-17.6 16,-15 13.4,1 C10,-2 8,-6 7,-8 C0,-5 -7,-5 -9.4,-7 C-10.4,-3 -11,-1 -13.4,1Z', hair, 2) + (hair === HAIR ? L('M-6,-12.6 C-3,-14 0,-14.2 3,-13.8', LIGHT, 2) : '')
  + FRONT_EYES[eye] + (brow === undefined ? '' : L(`M-7.4,${-3 - brow} L-2.6,${-3 + brow} M7.4,${-3 - brow} L2.6,${-3 + brow}`, INK, 1.8)) + FRONT_MOUTHS[mouth]
  + (noBlush ? '' : E(-8.4, 5.4, 2, 1.4, BLUSH, 0) + E(8.4, 5.4, 2, 1.4, BLUSH, 0));

export interface Stand {
  look?: Look; l?: readonly [XY, XY]; r?: readonly [XY, XY]; /** How long their legs and their body are, and where the feet are across. */ leg?: number; body?: number; feet?: readonly [number, number];
  shirt?: string; pants?: string; shoes?: string; tilt?: number; headDy?: number; /** Drawn over the shirt. */ over?: string; /** Off for arms held in front. */ armsUnder?: boolean;
}
/** From the front, standing on 0,0: `l` and `r` are the arms on the left and right of the picture, elbow then hand. */
export const front = ({ look, l = [[-18, -56], [-16, -42]], r = [[18, -56], [16, -42]], leg = 42, shirt = RED, pants = JEANS, tilt = 0, feet = [-6, 6], headDy = 0, over = '', armsUnder = true, shoes = PAPER, body = 34 }: Stand = {}): string => {
  const hip = -leg, n = hip - body;
  const arm = (s: XY, [elbow, hand]: readonly [XY, XY]): string => limb(`M${pt(s)} L${pt(elbow)} L${pt(hand)}`, SKIN, 6.4) + limb(`M${pt(s)} L${mid(s, elbow, .5)}`, shirt, 9);
  const arms = arm([-11, n + 6], l) + arm([11, n + 6], r);
  return (armsUnder ? arms : '') + limb(`M-5.4,${hip} L${feet[0]},-6`, pants, 9) + limb(`M5.4,${hip} L${feet[1]},-6`, pants, 9)
    + P(`M${feet[0] - 6},-6 h11 v7 h-14 c-.6,-3 .6,-7 3,-7z`, shoes, 2) + P(`M${feet[1] + 6},-6 h-11 v7 h14 c.6,-3 -.6,-7 -3,-7z`, shoes, 2) + P(`M-4.6,${n - 4} h9.2 v9 h-9.2z`, SKIN, 2)
    + P(`M-5,${n} C-13,${n + 1} -14.6,${n + 6} -13,${n + 14} L-11.4,${hip + 3} H11.4 L13,${n + 14} C14.6,${n + 6} 13,${n + 1} 5,${n} C3,${n + 3.4} -3,${n + 3.4} -5,${n}Z`, shirt, 2.2)
    + over + at(0, n - 12 + headDy, face(look), 1, tilt) + (armsUnder ? '' : arms);
};

/** A face this large is written with these, so one can be changed for a word: tears, a tongue, glasses. */
export const EYES = {
  open: E(-12, -62, 3.6, 4.8, INK, 0) + E(12, -62, 3.6, 4.8, INK, 0),
  shut: L('M-18,-62 C-15,-58 -9,-58 -6,-62 M18,-62 C15,-58 9,-58 6,-62', INK, 2.8),
  happy: L('M-18,-59 C-15,-66 -9,-66 -6,-59 M18,-59 C15,-66 9,-66 6,-59', INK, 2.8),
  wide: E(-12, -62, 7, 8, '#fff', 2) + E(12, -62, 7, 8, '#fff', 2) + E(-12, -62, 2.8, 3.6, INK, 0) + E(12, -62, 2.8, 3.6, INK, 0),
  half: E(-12, -60, 3.6, 3.6, INK, 0) + E(12, -60, 3.6, 3.6, INK, 0) + F('M-18,-68 H-6 V-61.4 H-18Z M6,-68 H18 V-61.4 H6Z', SKIN) + L('M-18,-61.6 H-6 M18,-61.6 H6', INK, 2.6),
  tight: L('M-18,-66 L-8,-61.6 L-18,-57.4 M18,-66 L8,-61.6 L18,-57.4', INK, 2.8),
  side: E(-12, -62, 7, 7.4, '#fff', 2) + E(12, -62, 7, 7.4, '#fff', 2) + E(-7.8, -61, 2.8, 3.4, INK, 0) + E(16.2, -61, 2.8, 3.4, INK, 0),
  up: E(-12, -62, 7, 7.4, '#fff', 2) + E(12, -62, 7, 7.4, '#fff', 2) + E(-9, -66, 2.8, 3.2, INK, 0) + E(15, -66, 2.8, 3.2, INK, 0),
};
export const BROWS = {
  angry: L('M-20,-78 L-6,-71 M20,-78 L6,-71', INK, 3.4),
  sad: L('M-20,-71 L-7,-77 M20,-71 L7,-77', INK, 3),
  up: L('M-19,-77 C-15,-81 -9,-81 -6,-78 M19,-77 C15,-81 9,-81 6,-78', INK, 3),
  flat: L('M-19,-74 H-6 M19,-74 H6', INK, 3),
};
export const MOUTHS = {
  smile: L('M-10,-47 C-6,-41 6,-41 10,-47', INK, 2.8),
  frown: L('M-9,-42 C-5,-48 5,-48 9,-42', INK, 2.8),
  flat: L('M-8,-45 H8', INK, 2.8),
  wavy: L('M-10,-44 C-7,-48 -4,-48 -2,-45 C0,-42 3,-42 5,-45 C7,-48 9,-47 10,-45', INK, 2.6),
  big: P('M-13,-50 C-5,-48 5,-48 13,-50 C13,-34 -13,-34 -13,-50Z', MOUTH, 2.2) + F('M-7,-39.6 C-4,-44 4,-44 7,-39.6 C3,-37 -3,-37 -7,-39.6Z', TONGUE),
  shout: P('M-11,-49 C-8,-54 8,-54 11,-49 C13,-38 7,-33.6 0,-33.6 C-7,-33.6 -13,-38 -11,-49Z', MOUTH, 2.2) + F('M-7,-38 C-4,-42 4,-42 7,-38 C4,-35 -4,-35 -7,-38Z', TONGUE),
  grit: P('M-11,-49 H11 V-40 H-11Z', '#fff', 2.2) + L('M-11,-44.6 H11 M-4,-49 V-40 M4,-49 V-40', INK, 1.5),
};
export interface Bust { eyes?: string; brows?: string; mouth?: string; shirt?: string; skin?: string; /** Null for none. */ blush?: string | null; /** Drawn over the face. */ over?: string; hair?: boolean }
/** Their head and shoulders from the front, filling the picture: for a feeling, or what a mouth or an eye does. */
export const lookAt = ({ eyes = EYES.open, brows = '', mouth = MOUTHS.smile, shirt = RED, skin = SKIN, blush = BLUSH, over = '', hair = true }: Bust = {}): string => P('M-42,4 C-42,-15 -32,-24 -13,-26 H13 C32,-24 42,-15 42,4Z', shirt)
  + P('M-11,-40 V-25 C-6,-18 6,-18 11,-25 V-40Z', skin, 2.2) + E(-30, -60, 5.4, 7.4, skin, 2.2) + E(30, -60, 5.4, 7.4, skin, 2.2) + P('M-29,-68 C-29,-96 29,-96 29,-68 C30,-45 18,-32 0,-32 C-18,-32 -30,-45 -29,-68Z', skin)
  + (hair ? P('M-31,-63 C-36,-95 -18,-105 2,-104 C22,-105 36,-94 31,-63 C27,-69 24,-76 21,-82 C8,-75 -11,-75 -19,-80 C-23,-75 -27,-69 -31,-63Z', HAIR) + L('M-15,-93 C-9,-97 -2,-98 5,-97', LIGHT, 3) : '')
  + (blush ? E(-19, -52, 5, 3.4, blush, 0) + E(19, -52, 5, 3.4, blush, 0) : '') + eyes + brows + mouth + over;
