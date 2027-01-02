// What to say to someone met at the bar before (regulars.ts), in each language: how to check something you remember of them,
// with a gap for it. The word for still is what there is to practice. Someone older is spoken to the way barLines.ts does.
// Pure, so it's tested.
import type { Language } from '../api';
import type { Fact } from './strangers';

/** One line, or two where someone older is spoken to another way. */
type Line = string | readonly [line: string, older: string];
/** `many`: what was liked is several, in the languages where the word for liking goes by that. */
type ByMany = (many: boolean) => Line;
type Lines = Record<Fact, Line | ByMany>;

const ENGLISH: Lines = { name: 'You’re…, right?', from: 'You’re from…, right?', work: 'Are you still…?', loves: 'Do you still like…?', hates: 'You still don’t like…, right?' };

const SAID: Record<Exclude<Language, 'en'>, Lines> = {
  // Each line's polite ending: `!` a statement's, `?` a question's.
  th: { name: 'คุณ…ใช่ไหม?', from: 'คุณเป็นคน…ใช่ไหม?', work: 'ยังเป็น…อยู่ไหม?', loves: 'ยังชอบ…อยู่ไหม?', hates: 'ยังไม่ชอบ…อยู่ใช่ไหม?' },
  es: {
    name: ['Eres…, ¿verdad?', 'Usted es…, ¿verdad?'], from: ['Eres de…, ¿verdad?', 'Usted es de…, ¿verdad?'], work: ['¿Sigues siendo…?', '¿Sigue siendo…?'],
    loves: (many) => [`¿Todavía te ${many ? 'gustan' : 'gusta'}…?`, `¿Todavía le ${many ? 'gustan' : 'gusta'}…?`], hates: (many) => [`¿${many ? 'Siguen' : 'Sigue'} sin gustarte…?`, `¿${many ? 'Siguen' : 'Sigue'} sin gustarle…?`],
  },
  fr: {
    name: ['Tu es…, c’est ça ?', 'Vous êtes…, c’est ça ?'], from: ['Tu viens de…, c’est ça ?', 'Vous venez de…, c’est ça ?'], work: ['Tu es toujours… ?', 'Vous êtes toujours… ?'],
    loves: ['Tu aimes toujours… ?', 'Vous aimez toujours… ?'], hates: ['Tu n’aimes toujours pas… ?', 'Vous n’aimez toujours pas… ?'],
  },
  de: {
    name: ['Du bist…, oder?', 'Sie sind…, oder?'], from: ['Du kommst aus…, oder?', 'Sie kommen aus…, oder?'], work: ['Bist du immer noch…?', 'Sind Sie immer noch…?'],
    loves: ['Magst du immer noch…?', 'Mögen Sie immer noch…?'], hates: ['Magst du … immer noch nicht?', 'Mögen Sie … immer noch nicht?'],
  },
  ru: {
    name: ['Тебя зовут…, да?', 'Вас зовут…, да?'], from: ['Ты из…, да?', 'Вы из…, да?'], work: ['Ты всё ещё работаешь…?', 'Вы всё ещё работаете…?'],
    loves: ['Ты всё ещё любишь…?', 'Вы всё ещё любите…?'], hates: ['Ты всё ещё не любишь…?', 'Вы всё ещё не любите…?'],
  },
  el: {
    name: ['Είσαι ο…, σωστά;', 'Είστε ο…, σωστά;'], from: ['Είσαι από…, σωστά;', 'Είστε από…, σωστά;'], work: ['Είσαι ακόμα…;', 'Είστε ακόμα…;'],
    loves: (many) => [`Σου ${many ? 'αρέσουν' : 'αρέσει'} ακόμα…;`, `Σας ${many ? 'αρέσουν' : 'αρέσει'} ακόμα…;`], hates: (many) => [`Ακόμα δεν σου ${many ? 'αρέσουν' : 'αρέσει'}…;`, `Ακόμα δεν σας ${many ? 'αρέσουν' : 'αρέσει'}…;`],
  },
  // "Pan" in the older person's line becomes "pani" for a woman (barLines.ts).
  pl: {
    name: ['Masz na imię…, prawda?', 'Ma pan na imię…, prawda?'], from: ['Jesteś z…, prawda?', 'Jest pan z…, prawda?'], work: ['Nadal jesteś…?', 'Nadal jest pan…?'],
    loves: ['Nadal lubisz…?', 'Nadal lubi pan…?'], hates: ['Nadal nie lubisz…?', 'Nadal nie lubi pan…?'],
  },
  nb: { name: 'Du heter…, ikke sant?', from: 'Du kommer fra…, ikke sant?', work: 'Er du fortsatt…?', loves: 'Liker du fortsatt…?', hates: 'Liker du fortsatt ikke…?' },
  ja: { name: '…さんですよね。', from: 'ご出身は…ですよね。', work: '今も…ですか。', loves: '今も…が好きですか。', hates: '今も…が苦手ですか。' },
};

const english = (line: Line): string => (typeof line === 'string' ? line : line[0]).replaceAll('’', "'");
const pick = (lines: Lines, fact: Fact, many: boolean): Line => { const line = lines[fact]; return typeof line === 'function' ? line(many) : line; };

/** Checking something remembered of them, with what it is left out. `many`: what they liked then is several. */
export const stillSo = (language: Language, fact: Fact, many: boolean): { line: Line; english: string } => { const said = english(pick(ENGLISH, fact, many)); return { line: language === 'en' ? said : pick(SAID[language], fact, many), english: said }; };
