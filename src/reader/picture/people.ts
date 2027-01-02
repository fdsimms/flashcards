// The people in a picture: one drawing with parts of its own (hair, clothes, face), so how somebody feels can change
// without drawing them again. See parts.ts for who may draw.
import { E, F, G, INK, L, P } from './ink';
import { CLOTH } from './cloth';
import type { Color, Wear, Wearer } from './things';

/** Hands on a counter are drawn with it too (stallParts.ts). */
export const SKIN = '#e6ae82';
export const SKIN_SHADE = '#cf9265', CHEEK = '#ef8f78';
const HAIR = '#3d2e35', HAIR_LIGHT = '#5d4852', STUBBLE = '#b98a73';
/** A grandmother is the woman with gray hair, and a grandfather the man (`aged`). */
type Who = 'man' | 'woman';
const BODY: Record<Wearer, Who> = { man: 'man', woman: 'woman', grandmother: 'woman', grandfather: 'man' };
const isOld = (who: Wearer) => who === 'grandmother' || who === 'grandfather';

/** How the seller at a stall looks (stallParts.ts), which isn't something to say of a person in a room. */
export type SellerMood = 'talking' | 'happy' | 'sorry';

/** How somebody at the bar looks (faces.ts). */
export type Mood = 'listening' | 'talking' | 'laughing' | 'surprised' | 'sorry';

/** `mood` is a person's state (things.ts), a seller's or somebody's at the bar; with none said yet, the mouth is a straight line. */
export function face(mood: string | undefined, shade: string = SKIN_SHADE, cheek: string = CHEEK): string {
  const wide = mood === 'surprised', sad = mood === 'sad' || mood === 'sorry';
  const eyes = mood === 'happy' || mood === 'laughing' ? L('M-12,-1 C-10.5,-4.5 -6.5,-4.5 -5,-1 M5,-1 C6.5,-4.5 10.5,-4.5 12,-1', INK, 2.4)
    : E(-8.5, -1, wide ? 3.4 : 2.8, wide ? 4.4 : 3.6, INK, 0) + E(8.5, -1, wide ? 3.4 : 2.8, wide ? 4.4 : 3.6, INK, 0) + E(-7.5, -2.5, 1.1, 1.3, '#fff', 0) + E(9.5, -2.5, 1.1, 1.3, '#fff', 0);
  const brows = wide ? L('M-13,-10 C-11,-12.5 -7,-12.5 -5,-11 M13,-10 C11,-12.5 7,-12.5 5,-11')
    : sad ? L('M-13.5,-6.5 L-5.5,-10.5 M13.5,-6.5 L5.5,-10.5')
    : L('M-12.5,-8 C-10.5,-10 -7.5,-10 -5.5,-8.5 M12.5,-8 C10.5,-10 7.5,-10 5.5,-8.5');
  const mouth = wide ? E(0, 11, 3.6, 4.6, '#a13c3c', 1.8)
    : mood === 'sad' ? L('M-6.5,13 C-3.5,8.5 3.5,8.5 6.5,13', INK, 2.4) + P('M12.5,5.5 C15.5,9.5 15.5,12.5 12.5,12.5 C9.5,12.5 9.5,9.5 12.5,5.5Z', '#8fd3f0', 1.4)
    : mood === 'sorry' ? L('M-4.5,11.5 C-2,9.5 2,9.5 4.5,11.5', INK, 2.2)
    : mood === 'smiling' ? P('M-8,7 H8 C8,16 -8,16 -8,7Z', '#a13c3c', 1.8) + F('M-6.6,8 H6.6 L6,10 H-6Z', '#fff')
    : mood === 'talking' ? P('M-6,8 H6 C6,15 -6,15 -6,8Z', '#a13c3c', 1.8) + F('M-3.5,12.5 C-1.5,11 1.5,11 3.5,12.5 C2,14 -2,14 -3.5,12.5Z', '#f08a86')
    : mood === 'laughing' ? P('M-7,7.5 H7 C7,15.5 -7,15.5 -7,7.5Z', '#a13c3c', 1.8) + F('M-5.6,8.5 H5.6 L5,10.3 H-5Z', '#fff')
    : mood === 'listening' ? L('M-5.5,9 C-3,12 3,12 5.5,9', INK, 2.2)
    : mood === 'happy' ? L('M-6,8.5 C-3.5,12.5 3.5,12.5 6,8.5', INK, 2.2)
    : L('M-4.5,10.5 H4.5', INK, 2.2);
  const cheeks = E(-14.5, 5.5, 3.6, 2.4, cheek, 0) + E(14.5, 5.5, 3.6, 2.4, cheek, 0);
  return cheeks + brows + eyes + L('M0,2 C1.5,3.5 1.5,5 -.5,5', shade) + mouth;
}

export const ears = (skin: string) => E(-22, 1, 4.6, 5.6, skin, 2.2) + E(22, 1, 4.6, 5.6, skin, 2.2);
export const skull = (skin: string, shade: string) => P('M-21.5,-6 C-21.5,-24 21.5,-24 21.5,-6 C22,10 13,20.5 0,20.5 C-13,20.5 -22,10 -21.5,-6Z', skin) + F('M8,18 C17,13 21,5 20.3,-6 C17,4 11,12 0,16 C2,18.5 5,19 8,18Z', shade);

/** `hatted`: a hat is going on, so a woman's hair is down, and no hair starts above the brim, where it would show round the crown. */
function head(whose: Wearer, mood: string | undefined, hatted = false): string {
  const who = BODY[whose], woman = who === 'woman';
  const back = !woman ? '' : hatted ? P('M-22,-18 C-29,-8 -31,22 -27,31 C-22,34 -15,32 -13,27 L-13,10 H13 L13,27 C15,32 22,34 27,31 C31,22 29,-8 22,-18Z', HAIR, 2.2)
    : E(0, -31, 11, 10, HAIR) + P('M-25,-4 C-29,-30 -12,-35 0,-35 C12,-35 29,-30 25,-4 C25,8 20,14 14,16 H-14 C-20,14 -25,8 -25,-4Z', HAIR) + P('M-7,-27.5 C-3,-25.5 3,-25.5 7,-27.5 L6,-23.5 C3,-22 -3,-22 -6,-23.5Z', '#e4574a', 1.8);
  const fringe = woman
    ? hatted ? P('M-23,-2 C-23.6,-9 -22.6,-14 -21,-18 H21 C22.6,-14 23.6,-9 23,-2 C20,-6 18,-11 16,-16 C6,-12 -6,-13 -12,-18 C-14,-11 -19,-6 -23,-2Z', HAIR, 2.2)
      : P('M-23,-2 C-26,-24 -12,-31 1,-30 C15,-31 26,-23 23,-2 C20,-6 18,-11 16,-16 C6,-12 -6,-13 -12,-18 C-14,-11 -19,-6 -23,-2Z', HAIR, 2.2) + L('M-14,-23 C-9,-27 -3,-28 3,-27.5', HAIR_LIGHT, 2.4)
    : hatted ? P('M-23,-3 C-23.6,-9 -22.6,-14 -21,-18 H21 C22.6,-14 23.6,-9 23,-3 C20,-6 19,-9 18,-13 C12,-11 8,-14 6,-17 C0,-12 -10,-12 -16,-15 C-18,-10 -20,-6 -23,-3Z', HAIR, 2.2)
      : P('M-23,-3 C-26,-20 -20,-30 -8,-30 C-4,-35 8,-34 12,-30 C22,-30 26,-18 23,-3 C20,-6 19,-9 18,-13 C12,-11 8,-14 6,-17 C0,-12 -10,-12 -16,-15 C-18,-10 -20,-6 -23,-3Z', HAIR, 2.2) + L('M-15,-22 C-11,-26 -6,-27 -2,-26.5', HAIR_LIGHT, 2.4);
  // On the man alone: a grandfather reads as grown from his gray hair and mustache.
  const stubble = whose === 'man' ? F('M-20,3 C-19,14 -10,20.5 0,20.5 C10,20.5 19,14 20,3 C14,9 8,5.5 0,5.5 C-8,5.5 -14,9 -20,3Z', STUBBLE) : '';
  const all = back + ears(SKIN) + skull(SKIN, SKIN_SHADE) + stubble + face(mood) + fringe;
  return isOld(whose) ? aged(all, who) : all;
}
/** Gray hair, lines by the eyes, and a mustache for him. */
function aged(drawn: string, who: Who): string {
  return drawn.replaceAll(HAIR, '#c9c6c6').replaceAll(HAIR_LIGHT, '#f1efef') + L('M-17,2 L-14.5,3 M17,2 L14.5,3', SKIN_SHADE, 1.6)
    + (who === 'man' ? P('M0,5.5 C-4,3.5 -9,5 -11,9.5 C-7,10.5 -3,10 0,8 C3,10 7,10.5 11,9.5 C9,5 4,3.5 0,5.5Z', '#f1efef', 1.6) : '');
}

const CLOTHES: Record<Wearer, { top: string; shade: string }> = { man: { top: '#6aa86a', shade: '#4e8a50' }, woman: { top: '#e9a63f', shade: '#c78325' }, grandmother: { top: '#a98bc9', shade: '#8a6cae' }, grandfather: { top: '#8fb0c9', shade: '#6f93ae' } };

/** What's above the legs, and a skirt with it: lifted by as much as a grown-up's legs are longer than they once were. */
const lifted = (drawn: string) => G('translate(0,-12)', drawn);
/**
 * A grown-up's small head and long legs, so one by themselves isn't taken for a boy or a girl (the owner's pick from a
 * mock, 2 January 2027, with the stubble, over only the proportions and leaving it as it was).
 */
const HEAD = 'translate(0,-107.5) scale(.76)';

/** Standing, seen from the front, hands empty: something they held would be one more thing to describe. */
export function standing(who: Wearer, mood: string | undefined): string {
  const { top, shade } = CLOTHES[who];
  const legs = BODY[who] === 'man'
    ? P('M-15,-58 H15 L14,-7 H3 L0,-44 L-3,-7 H-14Z', '#4d6796')
    : P('M-11,-36 H-3 V-5 H-11Z M3,-36 H11 V-5 H3Z', SKIN, 2.2) + lifted(P('M-16,-48 H16 L23,-19 C12,-15.5 -12,-15.5 -23,-19Z', '#3f7f8f') + F('M10,-47 H15.4 L22,-20 L13,-18Z', '#2f6674'));
  const shoes = P('M-17,-8 H-2 V-2 Q-2,0 -5,0 H-20 C-21,-5 -20,-8 -17,-8Z M17,-8 H2 V-2 Q2,0 5,0 H20 C21,-5 20,-8 17,-8Z', '#5b4a44', 2.2);
  const body = P('M-8,-88 C-20,-86 -24,-78 -23,-66 L-17,-43 H17 L23,-66 C24,-78 20,-86 8,-88Z', top) + F('M8,-44 H16 L22,-66 C23,-76 20,-83 14,-86 C16,-72 13,-58 8,-44Z', shade);
  const neck = P('M-6.5,-94 H6.5 V-86 C4,-81.5 -4,-81.5 -6.5,-86Z', SKIN, 2.2);
  const arm = (d: string, x: number, y: number) => L(d, INK, 11.5) + L(d, top, 7) + E(x, y, 5, 5, SKIN, 2.2);
  const up = mood === 'surprised';
  const arms = (up ? arm('M-20,-78 C-31,-80 -33,-90 -25,-98', -23, -101) : arm('M-20,-78 C-27,-70 -28,-60 -26,-52', -26, -48))
    + (up ? arm('M20,-78 C31,-80 33,-90 25,-98', 23, -101) : arm('M20,-78 C27,-70 28,-60 26,-52', 26, -48));
  return legs + shoes + lifted(body + neck + arms + G(HEAD, head(who, mood)));
}

/** A line that isn't said yet, and the paper in it. */
const PENCIL = '#b3a98f', PLAIN = '#fffdf7', PLAIN_SHADE = '#f3ecdc';

/**
 * Somebody in what's been said of their clothes (the owner's pick from a mock, 2 January 2027): each thing in its color, and only
 * penciled in, in dashes, until that's said, so a friend drawing them has something to ask about. One said without its color is a whole
 * line, still with no paint. With nothing said, it's a shirt, pants and shoes.
 */
export function dressed(who: Wearer, mood: string | undefined, wear: Wear): string {
  const of = (c: Color | '' | undefined) => (c ? CLOTH[c] : undefined);
  const shape = (d: string, c: Color | '' | undefined, width = 2.4) => `<path d="${d}" fill="${of(c)?.[0] ?? PLAIN}" stroke="${c ? INK : PENCIL}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"${c === undefined ? ' stroke-dasharray="4 3.4"' : ''}/>`;
  const shade = (d: string, c: Color | '' | undefined) => F(d, of(c)?.[1] ?? PLAIN_SHADE);
  const bare = P('M-11,-46 H-3 V-5 H-11Z M3,-46 H11 V-5 H3Z', SKIN, 2.2);
  const { dress, skirt, shorts, pants, hat, glasses } = wear, top = dress ?? wear.shirt;
  const lower = dress !== undefined ? bare
    : skirt !== undefined ? bare + lifted(shape('M-16,-48 H16 L23,-19 C12,-15.5 -12,-15.5 -23,-19Z', skirt) + shade('M10,-47 H15.4 L22,-20 L13,-18Z', skirt))
    : shorts !== undefined ? bare + lifted(shape('M-15.5,-46 H15.5 L17,-24 H2.5 L0,-32 L-2.5,-24 H-17Z', shorts) + shade('M9,-45 H14.4 L15.8,-25.2 H11Z', shorts))
    : shape('M-15,-58 H15 L14,-7 H3 L0,-44 L-3,-7 H-14Z', pants) + (pants ? shade('M8,-57 H13.8 L12.8,-8 H9Z', pants) : '');
  const shoes = shape('M-17,-8 H-2 V-2 Q-2,0 -5,0 H-20 C-21,-5 -20,-8 -17,-8Z M17,-8 H2 V-2 Q2,0 5,0 H20 C21,-5 20,-8 17,-8Z', wear.shoes, 2.2);
  const body = dress !== undefined
    ? shape('M-8,-88 C-20,-86 -24,-78 -22,-66 L-15,-50 L-26,-16 C-12,-11.5 12,-11.5 26,-16 L15,-50 L22,-66 C24,-78 20,-86 8,-88Z', dress)
      + shade('M8,-49 H14 L24.6,-17 L15,-14.6Z M8,-51 L21,-66 C22,-76 20,-83 14,-86 C16,-72 13,-60 8,-51Z', dress) + L('M-15,-50 C-6,-47.6 6,-47.6 15,-50', of(dress)?.[2] ?? PENCIL, dress ? 3.4 : 1.8)
    : shape('M-8,-88 C-20,-86 -24,-78 -23,-66 L-17,-43 H17 L23,-66 C24,-78 20,-86 8,-88Z', top) + (top ? shade('M8,-44 H16 L22,-66 C23,-76 20,-83 14,-86 C16,-72 13,-58 8,-44Z', top) : '');
  const { jacket, tie, scarf, socks, bag } = wear, up = mood === 'surprised';
  // Over the bottom of long pants, and only as much of them as a dress leaves.
  const inShoes = socks === undefined ? '' : (pants === undefined && (skirt !== undefined || shorts !== undefined) ? ['M-11.4,-21 H-2.6 V-7 H-11.4Z', 'M2.6,-21 H11.4 V-7 H2.6Z'] : ['M-13.4,-14 H-2.6 V-7 H-13.4Z', 'M2.6,-14 H13.4 V-7 H2.6Z']).map((d) => shape(d, socks, 2.2)).join('');
  const neck = P('M-6.5,-94 H6.5 V-86 C4,-81.5 -4,-81.5 -6.5,-86Z', SKIN, 2.2);
  const arm = (d: string, sleeve: string, x: number, y: number) => L(d, INK, 11.5) + L(d, SKIN, 7) + L(sleeve, top ? INK : PENCIL, 12.5) + L(sleeve, of(top)?.[0] ?? PLAIN, 8) + E(x, y, 5, 5, SKIN, 2.2);
  const arms = up
    ? arm('M-20,-78 C-31,-80 -33,-90 -25,-98', 'M-20,-78 C-25,-79 -28,-81 -29.400,-84.500', -23, -101) + arm('M20,-78 C31,-80 33,-90 25,-98', 'M20,-78 C25,-79 28,-81 29.400,-84.500', 23, -101)
    : arm('M-20,-78 C-27,-70 -28,-60 -26,-52', 'M-20,-78 C-24,-74 -25.6,-70 -26.4,-66', -26, -48) + arm('M20,-78 C27,-70 28,-60 26,-52', 'M20,-78 C24,-74 25.6,-70 26.4,-66', 26, -48);
  const on = hat === undefined ? '' : shape('M-16,-20 C-16,-40 -9,-43 0,-40 C9,-43 16,-40 16,-20Z', hat) + shade('M7,-39.6 C12.6,-39 14.8,-34 14.8,-21 H8.4 C10.4,-28 10,-35 7,-39.6Z', hat)
    + (hat ? P('M-16.4,-25 C-6,-22 6,-22 16.4,-25 V-19 C6,-16 -6,-16 -16.4,-19Z', hat === 'black' ? CLOTH.red[0] : CLOTH.black[0], 1.8) : '')
    + shape('M-35,-17 C-24,-25 24,-25 35,-17 C27,-10.5 -27,-10.5 -35,-17Z', hat) + shade('M10,-13.4 C22,-13.6 29,-15 33,-17 C29,-19.6 24,-20.6 18,-21 C22,-18 18,-15 10,-13.4Z', hat);
  const knot = tie === undefined ? '' : shape('M-4,-85.5 H4 L2.6,-79 L5.4,-58 L0,-52 L-5.4,-58 L-2.6,-79Z', tie, 1.8) + L('M-2.6,-79 H2.6', tie ? INK : PENCIL, 1.4);
  const long = (d: string, x: number, y: number) => L(d, jacket ? INK : PENCIL, 13.5) + L(d, of(jacket)?.[0] ?? PLAIN, 9) + E(x, y, 5, 5, SKIN, 2.2);
  const coat = jacket === undefined ? '' : shape('M-8,-88 C-21,-87 -25.5,-79 -24.5,-66 L-20,-38 H-7 L-5,-60Z', jacket) + shape('M8,-88 C21,-87 25.5,-79 24.5,-66 L20,-38 H7 L5,-60Z', jacket) + shade('M15,-40 H18.8 L23,-66 C24,-76 21,-83 16,-85 C18,-70 17,-55 15,-40Z', jacket)
    + ['M-8,-88 L-14,-74 L-5,-60 L-4,-82Z', 'M8,-88 L14,-74 L5,-60 L4,-82Z'].map((d) => `<path d="${d}" fill="${of(jacket)?.[2] ?? PLAIN}" stroke="${jacket ? INK : PENCIL}" stroke-width="1.8" stroke-linejoin="round"/>`).join('')
    + (up ? long('M-20.5,-78 C-31,-80 -33,-89 -26.5,-95', -23, -101) + long('M20.5,-78 C31,-80 33,-89 26.5,-95', 23, -101) : long('M-20.5,-78 C-27,-70 -28,-60 -26.5,-54', -26, -47) + long('M20.5,-78 C27,-70 28,-60 26.5,-54', 26, -47));
  const wrap = scarf === undefined ? '' : shape('M4,-84 L14,-83 L16,-56 L6,-55Z', scarf, 2) + L('M7,-61 L15,-62', of(scarf)?.[2] ?? PENCIL, 2.2) + shape('M-15,-90 C-8,-84 8,-84 15,-90 C18,-85 16,-79 10,-77.5 C4,-76 -4,-76 -10,-77.5 C-16,-79 -18,-85 -15,-90Z', scarf, 2) + L('M-9,-82 C-3,-80 3,-80 9,-82', of(scarf)?.[2] ?? PENCIL, 2);
  // From the hand, or from the arm when both are up.
  const carried = bag === undefined ? '' : G(`translate(${up ? '33,-48' : '34,-14'}) scale(.36)`, L('M-22,-46 C-20,-104 20,-104 22,-46', bag ? INK : PENCIL, 14) + L('M-22,-46 C-20,-104 20,-104 22,-46', of(bag)?.[1] ?? PLAIN, 7) + shape('M-44,-54 H44 L50,0 H-50Z', bag, 6) + (bag ? P('M-7,-44 H7 V-30 H-7Z', '#f5c63c', 4) : '')) + (up ? '' : E(26, -48, 5, 5, SKIN, 2.2));
  const frames = glasses === undefined ? '' : [['#ffffff', 5], [of(glasses)?.[0] ?? PENCIL, 2.8]].map(([c, w]) => `<path d="M-15.6,-.6 A7 7 0 1 1 -1.6,-.6 A7 7 0 1 1 -15.6,-.6Z M1.6,-.6 A7 7 0 1 1 15.6,-.6 A7 7 0 1 1 1.6,-.6Z M-1.8,-1.4 Q0,-3 1.8,-1.4 M-15.6,-1.6 L-20.6,-3 M15.6,-1.6 L20.6,-3" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`).slice(glasses === 'white' ? 1 : 0).join('');
  return lower + inShoes + shoes + lifted(body + neck + arms + knot + coat + wrap + G(HEAD, head(who, mood, hat !== undefined) + frames + on) + carried);
}

/** Behind a counter, with the hands to go on it (stallParts.ts); nothing below it is drawn. */
export function seller(mood: SellerMood): string {
  const strap = 'M-19,-30 L-12,-47 M19,-30 L12,-47';
  return P('M-38,0 C-40,-30 -32,-44 -13,-48 L13,-48 C32,-44 40,-30 38,0Z', '#f7f0df') + F('M24,-1 H37 C38,-22 33,-38 22,-44 C27,-30 27,-14 24,-1Z', '#e0d5bd') + P('M-7.5,-54 H7.5 V-46 C5,-40.5 -5,-40.5 -7.5,-46Z', SKIN, 2.2)
    + P('M-20,-30 C-8,-26.5 8,-26.5 20,-30 L24,0 H-24Z', '#d2503f') + L(strap, INK, 6) + L(strap, '#d2503f', 3) + P('M-9,-18 H9 V-8 C5,-5 -5,-5 -9,-8Z', '#b23f30', 1.8)
    + P('M-37,-22 C-43,-14 -44,-7 -42,-2 L-30,0 C-29,-6 -29,-13 -28,-18Z', '#f7f0df', 2.2) + P('M37,-22 C43,-14 44,-7 42,-2 L30,0 C29,-6 29,-13 28,-18Z', '#f7f0df', 2.2)
    + G('translate(0,-72)', head('woman', mood));
}
