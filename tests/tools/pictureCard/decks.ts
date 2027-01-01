import type { Card, CardKind, Note } from '../../../src/core/types';

/** Made-up decks for Picture cards: a word a line, as Entry, Meaning and what else its note has. */
type Row = [entry: string, meaning: string, extra?: Record<string, string>];
const thai = (entry: string, meaning: string, roman: string): Row => [entry, meaning, { Transliteration: roman }];
const greek = (entry: string, meaning: string, gender: string): Row => [entry, meaning, { Gender: gender }];

export const THAI = {
  where: [thai('อยู่', 'to be (somewhere)', 'yùu'), thai('บน', 'on; above', 'bon'), thai('ใต้', 'under; below', 'dtâi'), thai('ใน', 'in; inside', 'nai')],
  places: [thai('เตียง', 'bed', 'dtiang'), thai('โต๊ะ', 'table', 'dtó'), thai('เก้าอี้', 'chair', 'gâao-îi'), thai('ตู้เย็น', 'refrigerator; fridge', 'dtûu-yen'), thai('ตะกร้า', 'basket', 'dtà-grâa'), thai('ต้นไม้', 'tree', 'dtôn-máai')],
  things: [
    thai('แมว', 'cat', 'maaeo'), thai('หมา', 'dog', 'mǎa'), thai('นก', 'bird', 'nók'), thai('ช้าง', 'elephant', 'cháang'), thai('ควาย', 'water buffalo', 'khwaai'), thai('เต่า', 'turtle', 'dtào'),
    thai('เด็กผู้หญิง', 'girl (child)', 'dèk-phûu-yǐng'), thai('หมอน', 'pillow', 'mǎawn'), thai('ร่ม', 'umbrella', 'rôm'), thai('หมวก', 'hat; cap', 'mùak'), thai('รองเท้า', 'shoe; shoes', 'raawng-tháao'), thai('แตงโม', 'watermelon', 'dtaaeng-moo'),
  ],
};
export const GREEK = {
  where: [greek('είμαι', 'to be', ''), greek('πάνω', '1. on; on top of<br>2. above; over', ''), greek('κάτω', '1. down<br>2. under; below', ''), greek('μέσα', 'inside; in', '')],
  places: [greek('κρεβάτι', 'bed', 'n'), greek('σπίτι', 'house; home', 'n'), greek('αυτοκίνητο', 'car', 'n'), greek('δέντρο', 'tree', 'n'), greek('καρέκλα', 'chair', 'f')],
  things: [
    greek('γάτα', 'cat', 'f'), greek('σκύλος', 'dog', 'm'), greek('αρκούδα', 'bear', 'f'), greek('ποντίκι', 'mouse', 'n'), greek('κορίτσι', 'girl (child)', 'n'), greek('λιοντάρι', 'lion', 'n'),
    greek('άλογο', 'horse', 'n'), greek('πρόβατο', 'sheep', 'n'), greek('αγελάδα', 'cow', 'f'), greek('κουνέλι', 'rabbit', 'n'), greek('κουκουβάγια', 'owl', 'f'), greek('φίδι', 'snake', 'n'),
  ],
};

const card = (noteId: string, kind: CardKind, scheduledDays: number): Card =>
  ({ id: `${noteId}-${kind}`, noteId, kind, suspended: false, retired: false, sched: { state: scheduledDays ? 2 : 0, scheduledDays } }) as unknown as Card;

/** A deck of `rows`, each known; the ones `say` names have their meaning → word card going too. */
export function deckOf(deck: string, rows: readonly Row[], say: (entry: string) => boolean): { notes: Note[]; cards: Card[] } {
  const notes = rows.map(([Entry, Meaning, extra], i): Note => ({ id: `${deck}-${i}`, deck, model: 'Omnilanguage', fields: { Entry, Meaning, ...extra }, tags: [] }));
  return { notes, cards: notes.flatMap((n) => [card(n.id, 'forward', 20), card(n.id, 'reverse', say(n.fields.Entry!) ? 6 : 0)]) };
}
export const everyRow = (d: typeof THAI): Row[] => [...d.where, ...d.places, ...d.things];

/** The same numbers every time, from a seed. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
