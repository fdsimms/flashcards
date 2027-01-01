// How what there is to eat and drink at the bar (foods.ts) is drawn: a card's own drawing stood on a plate or in front of
// somebody, the bar's own glasses and snacks, a whole grilled fish and the menu. The owner picked them from a mock, 1 January
// 2027: grilled fish, skewers and fries where the card shows a live fish, raw meat and a raw potato. See parts.ts who may draw.
import { drawingShapes, INK } from '../../core/noteIcon';
import DRAWINGS from './barDrawings.json';
import { DRINKS, MAT, type DrinkId } from './drinks';
import BOXES from './foodBoxes.json';
import { FOODS, isDrink, type FoodId } from './foods';
import { E, F, G, L, P } from './ink';
import { SNACKS, type SnackId } from './snacks';

/** A whole one, grilled, on a long plate with lime. */
const FISH = E(0, -5, 35, 7.5, '#fdf8ec') + E(0, -6, 27, 4.6, '#e9dfcb', 0) + P('M16,-15 C21,-17 25,-24 32,-26 C30,-20 30,-14 33,-7 C26,-7 21,-11 16,-13Z', '#c98a3c', 2)
  + P('M-31,-13 C-27,-22 -14,-27 -2,-26 C8,-25 15,-20 19,-14 C14,-8 6,-5 -5,-4.5 C-16,-4 -27,-6 -31,-13Z', '#dfa24c', 2.2) + F('M-28,-10.5 C-18,-7 6,-7 17,-13 C13,-8 6,-6 -5,-5.5 C-15,-5 -24,-6.5 -28,-10.5Z', '#b97a31')
  + P('M-8,-26 C-4,-31 5,-31 9,-28 L6,-24.500Z', '#c98a3c', 1.9) + L('M-17,-23 C-14,-18 -14,-12 -17,-7.500', '#8a5420', 1.9) + L('M-8,-22 L-4,-9 M0,-22.500 L4,-9.500 M8,-20 L11,-11', '#7a4618', 2.6) + E(-22.5, -15.5, 2.3, 2.3, '#fff', 1.4) + E(-22.5, -15.5, .9, .9, INK, 0) + L('M-30.500,-12 L-26.500,-11', '#8a5420', 1.5)
  + E(21, -4.5, 6.2, 5, '#7fbf4d', 1.8) + E(21, -4.5, 4, 3, '#dff0b8', 0) + L('M21,-7.500 V-1.500 M17,-4.500 H25', '#9ccf6c', 1);
/** Lying open on the table. */
export const MENU_CARD = G('translate(0,-3)', P('M-30,2 L-25,-21 Q-12,-25 0,-20 Q12,-25 25,-21 L30,2 Q14,-3 0,2 Q-14,-3 -30,2Z', '#fdf8ec', 2.2) + L('M0,-20 V2', INK, 1.8)
  + E(-16, -14, 3.6, 2.8, '#e4574a', 1.2) + E(-17.5, -5.5, 3.9, 3, '#7fbf4d', 1.2) + E(8.5, -14, 3.6, 2.8, '#f2bd4f', 1.2) + E(8.5, -5.5, 3.9, 3, '#6f8fc4', 1.2)
  + L('M-10,-14.500 H-5 M-10.500,-6 H-5 M14.500,-14.500 H20.500 M14.500,-6 H22', '#a08c69', 2));

const PLATE = E(0, -5, 31, 7.5, '#fdf8ec') + E(0, -6, 23, 4.6, '#e9dfcb', 0);
/** The ones whose drawing already has a plate or a bowl, which stand on the table as they are. */
const ON_A_PLATE: readonly FoodId[] = ['chicken', 'noodles', 'soup', 'salad', 'pasta', 'pierogi', 'cake', 'fruit', 'tofu', 'rice'];
/** How tall each is on its plate, where that isn't `TALL`. */
const HEIGHTS: Partial<Record<FoodId, number>> = { corn: 44, grapes: 42, iceCream: 46, shrimp: 40, egg: 30, watermelon: 32, bread: 30, sandwich: 42, cheese: 32, candy: 30, tea: 36, coffee: 34, milk: 46, juice: 50, water: 44 };
const TALL = 38;

type Box = readonly number[];
const boxOf = (id: FoodId): Box => BOXES[id as keyof typeof BOXES];
const shapesOf = (id: FoodId): string => (drawingShapes(DRAWINGS[FOODS[id].drawing!]) ?? [])
  .map((s) => `<path d="${s.d}" fill="${s.fill ?? 'none'}"${s.line ? ` stroke="${s.line.color}" stroke-width="${s.line.width}" stroke-linejoin="round" stroke-linecap="round"` : ''}/>`).join('');
/** A card's drawing standing on `y`, its middle at 0 across, as big as fits. */
function stood(id: FoodId, width: number, height: number, y: number): string {
  const [x, top, w, h] = boxOf(id) as [number, number, number, number], k = Math.min(width / w, height / h);
  return G(`translate(${round(-(x + w / 2) * k)},${round(y - (top + h) * k)}) scale(${round(k)})`, shapesOf(id));
}
const round = (n: number) => Math.round(n * 1000) / 1000;

const isSnack = (id: string): id is SnackId => Object.hasOwn(SNACKS, id);
/** One of the bar's own, or the grilled fish. */
function drawnHere(id: FoodId): string | undefined {
  const { own } = FOODS[id];
  return own ? (isSnack(own) ? SNACKS[own] : DRINKS[own as DrinkId]) : id === 'fish' ? FISH : undefined;
}

/** One as it stands on the table, on (0,0), about 64 wide; a drink on its mat. */
export function served(id: FoodId, scale = 1): string {
  if (isDrink(id)) return MAT + G(`scale(${scale})`, drawnHere(id) ?? stood(id, 46, HEIGHTS[id] ?? TALL, 2));
  const own = drawnHere(id);
  return G(`scale(${scale})`, own ?? (ON_A_PLATE.includes(id) ? stood(id, 64, 52, 2) : PLATE + stood(id, 50, HEIGHTS[id] ?? TALL, -4.5)));
}

/** One by itself, filling a square: on the menu, and beside a line about it. */
export function foodAlone(id: FoodId): string {
  const own = drawnHere(id);
  const [x, y, size] = own ? (isDrink(id) ? [-31, -59, 62] : [-38, -56, 76]) : squareOf(boxOf(id));
  return `<svg viewBox="${x} ${y} ${size} ${size}" xmlns="http://www.w3.org/2000/svg">${own ?? shapesOf(id)}</svg>`;
}
/** The drawing's box as a square with a little room around it. */
const squareOf = ([x = 0, y = 0, w = 0, h = 0]: Box): [number, number, number] => { const size = Math.max(w, h) + 6; return [round(x + w / 2 - size / 2), round(y + h / 2 - size / 2), round(size)]; };
