// What to say to someone met at the bar before (regulars.ts), in each language: how to check something you remember of them,
// with a gap for it, and how to tell the friend what's different now and what isn't so anymore. The words for still, now and
// not anymore are what there is to practice. Someone older is spoken to the way barLines.ts does. Pure, so it's tested.
import type { Language } from '../api';
import type { Changing, Fact } from './strangers';

/** One line, or two where someone older is spoken to another way. */
type Line = string | readonly [line: string, older: string];
/** `many`: what was liked is several, in the languages where the word for liking goes by that. */
type ByMany = (many: boolean) => Line;
/** `who`: their name, or a word for them, which starts the line with a capital or not (`Who`). */
type Tell = (who: Who, many: boolean) => string;
export interface Who {
  /** At the start of a line. */
  first: string;
  /** Inside one. */
  inside: string;
  named: boolean;
}
interface Lines {
  still: Record<Fact, Line | ByMany>;
  now: Record<Changing, Tell>;
  /** What they can't stand has none: that it's fine now is another word in every language. */
  anymore: Record<'work' | 'loves', Tell>;
}

const ENGLISH: Lines = {
  still: { name: 'You’re…, right?', from: 'You’re from…, right?', work: 'Are you still…?', loves: 'Do you still like…?', hates: 'You still don’t like…, right?' },
  now: { work: (who) => `${who.first} is … now.`, loves: (who) => `${who.first} likes … now.`, hates: (who) => `${who.first} doesn’t like … now.` },
  anymore: { work: (who) => `${who.first} isn’t … anymore.`, loves: (who) => `${who.first} doesn’t like … anymore.` },
};

/** "Στον Νίκο": everyone met in Greek is a man (NAMES, strangers.ts), whose name drops its last letter there. */
const toHim = (who: Who): string => (who.named ? `στον ${who.first.slice(0, -1)}` : '');
const upper = (s: string) => s[0]!.toUpperCase() + s.slice(1);

const SAID: Record<Exclude<Language, 'en'>, Lines> = {
  // Each line's polite ending: `!` a statement's, `?` a question's.
  th: {
    still: { name: 'คุณ…ใช่ไหม?', from: 'คุณเป็นคน…ใช่ไหม?', work: 'ยังเป็น…อยู่ไหม?', loves: 'ยังชอบ…อยู่ไหม?', hates: 'ยังไม่ชอบ…อยู่ใช่ไหม?' },
    now: { work: (who) => `ตอนนี้${who.inside}เป็น…แล้ว!`, loves: (who) => `ตอนนี้${who.inside}ชอบ…!`, hates: (who) => `ตอนนี้${who.inside}ไม่ชอบ…!` },
    anymore: { work: (who) => `${who.first}ไม่ได้เป็น…แล้ว!`, loves: (who) => `${who.first}ไม่ชอบ…แล้ว!` },
  },
  es: {
    still: {
      name: ['Eres…, ¿verdad?', 'Usted es…, ¿verdad?'], from: ['Eres de…, ¿verdad?', 'Usted es de…, ¿verdad?'], work: ['¿Sigues siendo…?', '¿Sigue siendo…?'],
      loves: (many) => [`¿Todavía te ${many ? 'gustan' : 'gusta'}…?`, `¿Todavía le ${many ? 'gustan' : 'gusta'}…?`], hates: (many) => [`¿${many ? 'Siguen' : 'Sigue'} sin gustarte…?`, `¿${many ? 'Siguen' : 'Sigue'} sin gustarle…?`],
    },
    now: { work: (who) => `Ahora ${who.inside} es…`, loves: (who, many) => `Ahora a ${who.inside} le ${many ? 'gustan' : 'gusta'}…`, hates: (who, many) => `Ahora a ${who.inside} no le ${many ? 'gustan' : 'gusta'}…` },
    anymore: { work: (who) => `${who.first} ya no es…`, loves: (who, many) => `A ${who.inside} ya no le ${many ? 'gustan' : 'gusta'}…` },
  },
  fr: {
    still: {
      name: ['Tu es…, c’est ça ?', 'Vous êtes…, c’est ça ?'], from: ['Tu viens de…, c’est ça ?', 'Vous venez de…, c’est ça ?'], work: ['Tu es toujours… ?', 'Vous êtes toujours… ?'],
      loves: ['Tu aimes toujours… ?', 'Vous aimez toujours… ?'], hates: ['Tu n’aimes toujours pas… ?', 'Vous n’aimez toujours pas… ?'],
    },
    now: { work: (who) => `Maintenant, ${who.inside} est…`, loves: (who) => `Maintenant, ${who.inside} aime…`, hates: (who) => `Maintenant, ${who.inside} n’aime pas…` },
    anymore: { work: (who) => `${who.first} n’est plus…`, loves: (who) => `${who.first} n’aime plus…` },
  },
  de: {
    still: {
      name: ['Du bist…, oder?', 'Sie sind…, oder?'], from: ['Du kommst aus…, oder?', 'Sie kommen aus…, oder?'], work: ['Bist du immer noch…?', 'Sind Sie immer noch…?'],
      loves: ['Magst du immer noch…?', 'Mögen Sie immer noch…?'], hates: ['Magst du … immer noch nicht?', 'Mögen Sie … immer noch nicht?'],
    },
    now: { work: (who) => `Jetzt ist ${who.inside}…`, loves: (who) => `Jetzt mag ${who.inside}…`, hates: (who) => `Jetzt mag ${who.inside} … nicht.` },
    anymore: { work: (who) => `${who.first} ist nicht mehr…`, loves: (who) => `${who.first} mag … nicht mehr.` },
  },
  ru: {
    still: {
      name: ['Тебя зовут…, да?', 'Вас зовут…, да?'], from: ['Ты из…, да?', 'Вы из…, да?'], work: ['Ты всё ещё работаешь…?', 'Вы всё ещё работаете…?'],
      loves: ['Ты всё ещё любишь…?', 'Вы всё ещё любите…?'], hates: ['Ты всё ещё не любишь…?', 'Вы всё ещё не любите…?'],
    },
    now: { work: (who) => `Теперь ${who.inside} работает…`, loves: (who) => `Теперь ${who.inside} любит…`, hates: (who) => `Теперь ${who.inside} не любит…` },
    anymore: { work: (who) => `${who.first} больше не работает…`, loves: (who) => `${who.first} больше не любит…` },
  },
  el: {
    still: {
      name: ['Είσαι ο…, σωστά;', 'Είστε ο…, σωστά;'], from: ['Είσαι από…, σωστά;', 'Είστε από…, σωστά;'], work: ['Είσαι ακόμα…;', 'Είστε ακόμα…;'],
      loves: (many) => [`Σου ${many ? 'αρέσουν' : 'αρέσει'} ακόμα…;`, `Σας ${many ? 'αρέσουν' : 'αρέσει'} ακόμα…;`], hates: (many) => [`Ακόμα δεν σου ${many ? 'αρέσουν' : 'αρέσει'}…;`, `Ακόμα δεν σας ${many ? 'αρέσουν' : 'αρέσει'}…;`],
    },
    now: {
      work: (who) => `Τώρα ${who.named ? `ο ${who.first} ` : ''}είναι…`, loves: (who, many) => `Τώρα ${toHim(who) || 'του'} ${many ? 'αρέσουν' : 'αρέσει'}…`,
      hates: (who, many) => `Τώρα ${who.named ? `${toHim(who)} δεν` : 'δεν του'} ${many ? 'αρέσουν' : 'αρέσει'}…`,
    },
    anymore: { work: (who) => `${who.named ? `Ο ${who.first} δεν` : 'Δεν'} είναι πια…`, loves: (who, many) => `${who.named ? `${upper(toHim(who))} δεν` : 'Δεν του'} ${many ? 'αρέσουν' : 'αρέσει'} πια…` },
  },
  // "Pan" in the older person's line becomes "pani" for a woman (barLines.ts).
  pl: {
    still: {
      name: ['Masz na imię…, prawda?', 'Ma pan na imię…, prawda?'], from: ['Jesteś z…, prawda?', 'Jest pan z…, prawda?'], work: ['Nadal jesteś…?', 'Nadal jest pan…?'],
      loves: ['Nadal lubisz…?', 'Nadal lubi pan…?'], hates: ['Nadal nie lubisz…?', 'Nadal nie lubi pan…?'],
    },
    now: { work: (who) => `Teraz ${who.inside} jest…`, loves: (who) => `Teraz ${who.inside} lubi…`, hates: (who) => `Teraz ${who.inside} nie lubi…` },
    anymore: { work: (who) => `${who.first} już nie jest…`, loves: (who) => `${who.first} już nie lubi…` },
  },
  nb: {
    still: { name: 'Du heter…, ikke sant?', from: 'Du kommer fra…, ikke sant?', work: 'Er du fortsatt…?', loves: 'Liker du fortsatt…?', hates: 'Liker du fortsatt ikke…?' },
    now: { work: (who) => `Nå er ${who.inside}…`, loves: (who) => `Nå liker ${who.inside}…`, hates: (who) => `Nå liker ${who.inside} ikke…` },
    anymore: { work: (who) => `${who.first} er ikke … lenger.`, loves: (who) => `${who.first} liker ikke … lenger.` },
  },
  ja: {
    still: { name: '…さんですよね。', from: 'ご出身は…ですよね。', work: '今も…ですか。', loves: '今も…が好きですか。', hates: '今も…が苦手ですか。' },
    now: { work: (who) => `${who.first}は今、…です。`, loves: (who) => `${who.first}は今、…が好きです。`, hates: (who) => `${who.first}は今、…が苦手です。` },
    anymore: { work: (who) => `${who.first}はもう…ではありません。`, loves: (who) => `${who.first}はもう…が好きではありません。` },
  },
};

type Pair = { line: Line; english: string };
const english = (line: Line): string => (typeof line === 'string' ? line : line[0]).replaceAll('’', "'");
const both = (language: Language, pick: (lines: Lines) => Line): Pair => ({ line: language === 'en' ? english(pick(ENGLISH)) : pick(SAID[language]), english: english(pick(ENGLISH)) });

/** Checking something remembered of them, with what it is left out. `many`: what they liked then is several. */
export const stillSo = (language: Language, fact: Fact, many: boolean): Pair => both(language, ({ still: { [fact]: line } }) => (typeof line === 'function' ? line(many) : line));

/** Telling the friend what's different: how it is now, and that it isn't as it was. `many`: what they like now is several, and what they did then. */
export function saysNew(language: Language, fact: Changing, who: Who, whoEnglish: string, many: { now: boolean; then: boolean }): Pair[] {
  const named: Who = { first: whoEnglish, inside: whoEnglish, named: true }, as = (lines: Lines): Who => (lines === ENGLISH ? named : who);
  return [both(language, (l) => l.now[fact](as(l), many.now)), ...(fact === 'hates' ? [] : [both(language, (l) => l.anymore[fact](as(l), many.then))])];
}
