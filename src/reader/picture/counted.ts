// What a lesson on counting (lesson.ts) has to count, and the word that goes with each. Pure, so it's tested.
import { drawingShapes, SHAPES_BOX } from '../../core/noteIcon';
import { THAI_COUNTING_WORDS } from '../../core/thaiCounting';
import DRAWINGS from './lessonDrawings.json';

/** The counting words a lesson at the market teaches. */
export const COUNT_WORDS = ['ลูก', 'ใบ', 'แก้ว'] as const;
export type CountWord = (typeof COUNT_WORDS)[number];
export const isCountWord = (v: unknown): v is CountWord => COUNT_WORDS.includes(v as CountWord);

interface Thing {
  /** In Thai, as the server's counting.py knows it. */
  thing: string;
  name: string;
  /** More than one, after the number: "three mangoes". */
  many: string;
  word: CountWord;
  /** The card drawing it's shown as (server/speech/franki_speech/drawings.json), where that isn't its own id. */
  drawing?: string;
}
const TABLE = {
  mango: { thing: 'มะม่วง', name: 'mango', many: 'mangoes', word: 'ลูก' },
  orange: { thing: 'ส้ม', name: 'orange', many: 'oranges', word: 'ลูก' },
  apple: { thing: 'แอปเปิ้ล', name: 'apple', many: 'apples', word: 'ลูก' },
  ball: { thing: 'ลูกบอล', name: 'ball', many: 'balls', word: 'ลูก' },
  handbag: { thing: 'กระเป๋า', name: 'bag', many: 'bags', word: 'ใบ' },
  hat: { thing: 'หมวก', name: 'hat', many: 'hats', word: 'ใบ' },
  plate: { thing: 'จาน', name: 'plate', many: 'plates', word: 'ใบ' },
  coffee: { thing: 'กาแฟ', name: 'coffee', many: 'coffees', word: 'แก้ว' },
  tea: { thing: 'ชา', name: 'tea', many: 'teas', word: 'แก้ว' },
  water: { thing: 'น้ำ', name: 'water', many: 'glasses of water', word: 'แก้ว', drawing: 'glass' },
  juice: { thing: 'น้ำส้ม', name: 'orange juice', many: 'orange juices', word: 'แก้ว' },
} as const satisfies Record<string, Thing>;
export type CountedId = keyof typeof TABLE;
export const COUNTED: Record<CountedId, Thing> = TABLE;
export const COUNTED_IDS = Object.keys(TABLE) as CountedId[];
export const isCounted = (v: unknown): v is CountedId => typeof v === 'string' && Object.hasOwn(TABLE, v);

export const drawingId = (id: CountedId): string => COUNTED[id].drawing ?? id;
/** As an SVG of its own, as big as what it's in. */
export const drawingFor = (id: CountedId): string => {
  const shapes = (drawingShapes((DRAWINGS as Record<string, string>)[drawingId(id)] ?? '') ?? []).map(({ d, fill, line }) => `<path d="${d}" fill="${fill ?? 'none'}"${line ? ` stroke="${line.color}" stroke-width="${line.width}" stroke-linecap="round" stroke-linejoin="round"` : ''}/>`);
  return shapes.length ? `<svg viewBox="0 0 ${SHAPES_BOX} ${SHAPES_BOX}" xmlns="http://www.w3.org/2000/svg">${shapes.join('')}</svg>` : '';
};
export const countedBy = (word: CountWord): CountedId[] => COUNTED_IDS.filter((id) => COUNTED[id].word === word);

/** What each counts, as the pad says it, and in a word for a tile. */
export const COUNTS: Record<CountWord, { on: string; short: string }> = {
  ลูก: { on: 'fruit and balls', short: 'fruit' },
  ใบ: { on: 'bags, hats and plates', short: 'bags' },
  แก้ว: { on: 'glasses and cups of a drink', short: 'drinks' },
};
export const romanOf = (word: CountWord): string => THAI_COUNTING_WORDS[word]?.roman ?? '';

const IN_ENGLISH = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], IN_THAI = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า', 'สิบ'];
export const thaiNumber = (n: number): string => IN_THAI[n] ?? String(n);
export const englishNumber = (n: number): string => IN_ENGLISH[n] ?? String(n);
export const someOf = (id: CountedId, count: number): string => `${englishNumber(count)} ${count === 1 ? COUNTED[id].name : COUNTED[id].many}`;
