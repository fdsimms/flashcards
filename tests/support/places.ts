import type { Stage } from '../../src/reader/picture/stage';
import { makePlay, type RolePlay } from '../../src/reader/picture/play';

/** A drawing of one shape. */
export const LEAF = '#56a04c~2.4 M10,10 L90,10 L50,90 Z';
export const PIER: Stage = {
  mood: 'talking', sky: 'day', ground: 'sea', lights: false, front: 'counter',
  wears: { top: 'shirt', color: 'blue', over: 'badge', over_color: 'white', head: 'cap', head_color: 'red' },
  behind: [{ drawing: 'ferry', where: 'left', size: 'large' }],
  table: ['ticket', 'clock'],
};
/** The ferry pier as the server writes it. */
export const PLACE = {
  title: 'At the ferry pier', you: 'a traveler', who: 'The ticket seller', goals: ['Find out when the next boat is', 'Buy two tickets', 'Ask where to put your bags'],
  facts: ["The nine o'clock boat is full."], stage: PIER, drawings: { ticket: LEAF, clock: LEAF }, made: [], to_draw: [{ name: 'ferry', what: 'a small white ferry' }],
  ready: { line: 'หลับตา', english: 'Close your eyes.', words: [], unknown: [], done: false, repeat: false, audio: null, voice: 'x' },
};
export const pier = (): RolePlay => makePlay('a ferry', PLACE)!;
