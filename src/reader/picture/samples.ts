// The pictures that stand for each game before it begins: on its row in Situations and on its start screen. Always
// the same, so what a new one will show isn't given away.
import type { Dish } from './orders';
import type { Placed } from './picture';
import type { Meeting } from './strangers';

/** Describing a picture, on its row in Situations. */
export const ROW_SAMPLE: readonly Placed[] = [
  { thing: 'table' }, { thing: 'mango', place: 'on', of: 'table' }, { thing: 'hat', place: 'on', of: 'table' },
  { thing: 'cat', place: 'under', of: 'table', state: 'sleeping' }, { thing: 'door', state: 'open', color: 'blue' }, { thing: 'man', state: 'sad' }, { thing: 'window' },
];

/** On its start screen: a picture, and a drawing of it with the dog left out. */
export const START_SAMPLE: readonly Placed[] = [
  { thing: 'table' }, { thing: 'cat', place: 'on', of: 'table', state: 'sitting' }, { thing: 'dog', state: 'sleeping' }, { thing: 'door', color: 'blue' },
];
export const START_DRAWING: readonly Placed[] = START_SAMPLE.filter((p) => p.thing !== 'dog');

/** Moving day, with everything put away. */
export const MOVE_SAMPLE: readonly Placed[] = [
  { thing: 'bed' }, { thing: 'table' }, { thing: 'window' }, { thing: 'basket' }, { thing: 'pillow', place: 'on', of: 'bed' },
  { thing: 'shoes', place: 'under', of: 'bed', color: 'red' }, { thing: 'flowers', place: 'on', of: 'table' }, { thing: 'book', place: 'in', of: 'basket' },
];

/** Spot the difference: the learner's, and the friend's with another color of shirt. */
export const DIFFER_SAMPLE: readonly Placed[] = [
  { thing: 'table' }, { thing: 'shirt', place: 'on', of: 'table', color: 'red' }, { thing: 'cat', place: 'under', of: 'table', state: 'sleeping' }, { thing: 'door', color: 'blue' },
];
export const DIFFER_THEIRS: readonly Placed[] = DIFFER_SAMPLE.map((p) => (p.thing === 'shirt' ? { ...p, color: 'green' } : p));

/** At the bar. */
export const BAR_SAMPLE: Omit<Meeting, 'language'> = { game: 'meet', name: 'Ploy', spelled: 'พลอย', gender: 'female', face: 'denim', manner: 'cheerful', home: 'Chiang Mai', work: 'nurse', loves: 'dogs', hates: 'spicy', shared: 'loves', drink: 'orange', snacks: [], menu: [{ id: 'fish', price: 180 }] };
/** With something ordered, and the menu still there. */
export const BAR_SAMPLE_DISH: Dish = { id: 'fish', asked: 'fish' };
