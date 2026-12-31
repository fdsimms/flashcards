// The pictures that stand for describing one before it begins: on its row in Situations and on its start screen. Always
// the same, so what a new one will show isn't given away.
import type { Placed } from './picture';

/** On its row in Situations. */
export const ROW_SAMPLE: readonly Placed[] = [
  { thing: 'table' }, { thing: 'mango', place: 'on', of: 'table' }, { thing: 'hat', place: 'on', of: 'table' },
  { thing: 'cat', place: 'under', of: 'table', state: 'sleeping' }, { thing: 'door', state: 'open' }, { thing: 'man', state: 'sad' }, { thing: 'window' },
];

/** On its start screen: a picture, and a drawing of it with the dog left out. */
export const START_SAMPLE: readonly Placed[] = [
  { thing: 'table' }, { thing: 'cat', place: 'on', of: 'table', state: 'sitting' }, { thing: 'dog', state: 'sleeping' }, { thing: 'door' },
];
export const START_DRAWING: readonly Placed[] = START_SAMPLE.filter((p) => p.thing !== 'dog');
