import type { Drill, DrillUse, Round } from '../../src/reader/picture/drill';

export const use = (key: string, more: Partial<DrillUse> = {}): DrillUse => ({ key, word: 'แล้ว', means: key, text: `${key} แล้ว`, english: `English ${key}`, where: 'After the verb', ...more });
/** A round answered with its number. */
export const round = (key: string, n: number, more: Partial<Round> = {}): Round => ({ use: key, mixed: false, kind: 'free', ask: `ถาม ${n}`, ask_english: `Ask ${n}`, tell: `Tell ${n}`, cues: [], answer: `ตอบ ${n}`, answer_english: `Answer ${n}`, also: [], glosses: {}, ...more });
/** Two uses with two rounds each, and two of them mixed. */
export const drill = (more: Partial<Drill> = {}): Drill => ({
  game: 'drill', word: 'แล้ว', means: 'already; now', uses: [use('done', { means: 'already, before now' }), use('nomore', { means: 'not anymore' })], rest: [use('then')], length: 5,
  rounds: [round('done', 0), round('done', 1), round('nomore', 2), round('nomore', 3), round('done', 4, { mixed: true }), round('nomore', 5, { mixed: true })], drawings: {}, ...more,
});
