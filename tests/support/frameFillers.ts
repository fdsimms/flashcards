import { FRAME_CATEGORIES, JAPANESE_FORM_LABELS, builtinFormLabels, type FrameCategory, type FrameFiller } from '../../src/tools/frames';

/** Each form a sentence can ask for, so no word is left out for want of one. */
const forms = (text: string, roman: string) => Object.fromEntries([...JAPANESE_FORM_LABELS, ...Object.values(builtinFormLabels()).flat()].map((label) => [label, { text: `${text}-${label}`, roman: `${roman}-${label}` }]));

/** Words for every sentence to draw from: nouns of any category, then the verbs and describing words that only some sentences take ("I got pushed.", "Slower, please."). */
export const EVERY_FRAME_FILLERS: FrameFiller[] = [
  ...['ธนาคาร', 'ตลาด', 'โรงเรียน', 'น้ำ', 'กุญแจ', 'ร้านกาแฟ', 'โชค', 'สุขภาพ'].map((text, i) => ({ id: String(i), text, roman: `w${i}`, meaning: ['luck', 'health'][i - 6] ?? `word ${i}`, noun: i < 4 ? 'count' as const : i < 6 ? 'name' as const : 'mass' as const, categories: [...FRAME_CATEGORIES] as FrameCategory[], gender: (['m', 'f', 'n'] as const)[i % 3], aspect: (['perfective', 'imperfective'] as const)[i % 2], classifier: { text: 'อัน', roman: 'an' }, forms: forms(text, `w${i}`) })),
  ...['to push', 'to pull'].map((meaning, i) => ({ id: `v${i}`, text: `v${i}`, roman: `v${i}`, meaning, transitive: true, categories: ['action'] as FrameCategory[], forms: forms(`v${i}`, `v${i}`) })),
  ...['slow', 'cheap'].map((meaning, i) => ({ id: `q${i}`, text: `q${i}`, roman: `q${i}`, meaning, categories: ['quality'] as FrameCategory[] })),
];
