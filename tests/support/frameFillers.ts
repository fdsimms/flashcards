import { FRAME_CATEGORIES, JAPANESE_FORM_LABELS, builtinFormLabels, type FrameCategory, type FrameFiller } from '../../src/tools/frames';

/** Each form a sentence can ask for, so no word is left out for want of one. */
const forms = (text: string, roman: string) => Object.fromEntries([...JAPANESE_FORM_LABELS, ...Object.values(builtinFormLabels()).flat()].map((label) => [label, { text: `${text}-${label}`, roman: `${roman}-${label}` }]));

const VERBS: readonly [string, boolean][] = [['to push', true], ['to pull', true], ['to read', true], ['to travel', false], ['to cook', false], ['to write', false], ['to swim', false], ['to move', false], ['to wait', false], ['to leave', false], ['to arrive', false], ['to fall', false], ['to forget', false]];

/** Words for every sentence to draw from: nouns of any category, then the verbs and describing words that only some sentences take ("I got pushed.", "Slower, please."). */
export const EVERY_FRAME_FILLERS: FrameFiller[] = [
  ...['ธนาคาร', 'ตลาด', 'โรงเรียน', 'น้ำ', 'กุญแจ', 'ร้านกาแฟ', 'โชค', 'สุขภาพ'].map((text, i) => ({ id: String(i), text, roman: `w${i}`, meaning: ['luck', 'health'][i - 6] ?? `word ${i}`, noun: i < 4 ? 'count' as const : i < 6 ? 'name' as const : 'mass' as const, categories: [...FRAME_CATEGORIES] as FrameCategory[], gender: (['m', 'f', 'n'] as const)[i % 3], aspect: (['perfective', 'imperfective'] as const)[i % 2], classifier: { text: 'อัน', roman: 'an' }, forms: forms(text, `w${i}`) })),
  // People, things and places with the facts the sentences about liking and closeness ask for (nounFacts.ts).
  ...([['mother', 'person'], ['father', 'person'], ['older brother', 'person'], ['boss', 'person'], ['phone', 'thing'], ['bike', 'thing'], ['city', 'place'], ['house', 'place']] as const).map(([meaning, category], i) => ({ id: meaning, text: meaning, roman: meaning, meaning, noun: 'count' as const, categories: [category], gender: (['m', 'f', 'n'] as const)[i % 3], classifier: { text: 'อัน', roman: 'an' }, forms: forms(meaning, meaning) })),
  // What there can be none of ("There's no {}.").
  ...['milk', 'rice', 'bread'].map((meaning) => ({ id: meaning, text: meaning, roman: meaning, meaning, noun: 'mass' as const, categories: ['food'] as FrameCategory[], gender: 'm' as const, forms: forms(meaning, meaning) })),
  // Between them they have every fact a sentence asks for (verbFacts.ts), and each is there in both aspects.
  ...VERBS.flatMap(([meaning, transitive]) => (['perfective', 'imperfective'] as const).map((aspect) => ({ id: `${meaning} ${aspect}`, text: `${meaning.slice(3)}-${aspect}`, roman: meaning.slice(3), meaning, transitive, aspect, categories: ['action', 'task', 'activity'] as FrameCategory[], forms: forms(meaning.slice(3), meaning.slice(3)) }))),
  // The days, by name: Russian says "last" of a day of the week and nothing else, and Spanish and French "since" (`FramePattern.only`).
  ...([['понедельник', 'Monday', 'm'], ['вторник', 'Tuesday', 'm'], ['среда', 'Wednesday', 'f'], ['воскресенье', 'Sunday', 'n'], ['lunes', 'Monday', 'm'], ['martes', 'Tuesday', 'm'], ['miércoles', 'Wednesday', 'm'], ['lundi', 'Monday', 'm'], ['mardi', 'Tuesday', 'm'], ['mercredi', 'Wednesday', 'm']] as const).map(([text, meaning, gender]) => ({ id: text, text, roman: text, meaning, noun: 'name' as const, categories: ['time'] as FrameCategory[], gender, forms: forms(text, text) })),
  // What French says "last" of with an article: "La semaine dernière".
  ...([['semaine', 'week', 'f'], ['mois', 'month', 'm'], ['nuit', 'night', 'f']] as const).map(([text, meaning, gender]) => ({ id: text, text, roman: text, meaning, noun: 'count' as const, categories: ['time'] as FrameCategory[], gender, forms: forms(text, text) })),
  // Spanish's and French's verbs with se, the only ones their lessons on them ask for (`FramePattern.only`), and French's with être in the past.
  ...([['levantarse', 'to get up'], ['despertarse', 'to wake up'], ['acostarse', 'to go to bed'], ['se lever', 'to get up'], ['se réveiller', 'to wake up'], ['se coucher', 'to go to bed'], ['arriver', 'to arrive'], ['partir', 'to leave'], ['tomber', 'to fall']] as const).map(([text, meaning]) => ({ id: text, text, roman: text, meaning, transitive: false, categories: ['action'] as FrameCategory[], forms: forms(text, text) })),
  // German's days, its verbs whose first part comes off and its verbs with sich, each the only ones a sentence of its asks for.
  ...['Montag', 'Dienstag', 'Mittwoch'].map((text, i) => ({ id: text, text, roman: text, meaning: ['Monday', 'Tuesday', 'Wednesday'][i], noun: 'name' as const, categories: ['time'] as FrameCategory[], gender: 'm' as const, forms: forms(text, text) })),
  ...([['aufstehen', 'to get up'], ['aufwachen', 'to wake up'], ['sich waschen', 'to wash'], ['sich ausruhen', 'to rest'], ['sich anziehen', 'to get dressed']] as const).map(([text, meaning]) => ({ id: text, text, roman: text, meaning, transitive: false, categories: ['action'] as FrameCategory[], forms: forms(text, text) })),
  // Greek's days, and its verbs in -μαι of a morning and an evening.
  ...([['Δευτέρα', 'Monday', 'f'], ['Τρίτη', 'Tuesday', 'f'], ['Σάββατο', 'Saturday', 'n']] as const).map(([text, meaning, gender]) => ({ id: text, text, roman: text, meaning, noun: 'name' as const, categories: ['time'] as FrameCategory[], gender, forms: forms(text, text) })),
  ...([['σηκώνομαι', 'to get up'], ['ντύνομαι', 'to get dressed'], ['κοιμάμαι', 'to sleep']] as const).map(([text, meaning]) => ({ id: text, text, roman: text, meaning, transitive: false, categories: ['action'] as FrameCategory[], forms: forms(text, text) })),
  ...[['หัว', 'head'], ['มือ', 'hand'], ['ตา', 'eye'], ['ฟัน', 'tooth'], ['หมา', 'dog'], ['แมงมุม', 'spider']].map(([text, meaning], i) => ({ id: meaning, text, roman: meaning, meaning, noun: 'count' as const, categories: ['thing'] as FrameCategory[], gender: (['m', 'f'] as const)[i % 2], forms: forms(meaning, meaning) })),
  ...['slow', 'fast', 'cheap'].map((meaning, i) => ({ id: `q${i}`, text: `q${i}`, roman: `q${i}`, meaning, categories: ['quality'] as FrameCategory[] })),
];
