import { cut, type FormAt, type ModelVerb, type TenseGroups, type VerbGroup } from '../verbRules';

/**
 * Japanese's verb groups (verbGroups.ts), called by the names lessons use: る verbs (ichidan), う verbs (godan) and する verbs. Whether a
 * verb in -る is one or the other is read off its own forms, since 切る and 着る don't say.
 */

const ROWS: Readonly<Record<string, readonly [string, string, string, string]>> = {
  う: ['わ', 'い', 'え', 'お'], く: ['か', 'き', 'け', 'こ'], ぐ: ['が', 'ぎ', 'げ', 'ご'], す: ['さ', 'し', 'せ', 'そ'], つ: ['た', 'ち', 'て', 'と'],
  ぬ: ['な', 'に', 'ね', 'の'], ぶ: ['ば', 'び', 'べ', 'ぼ'], む: ['ま', 'み', 'め', 'も'], る: ['ら', 'り', 'れ', 'ろ'],
};
type Row = 'a' | 'i' | 'e' | 'o';
const COLUMN: Record<Row, number> = { a: 0, i: 1, e: 2, o: 3 };
/** A う verb with its last kana moved to another row: 書く on `i` is 書き. する is none, though すれば looks like one. */
const moved = (verb: string, row: Row): string | undefined => {
  const to = verb.length > 1 && !verb.endsWith('する') ? ROWS[verb.slice(-1)]?.[COLUMN[row]] : undefined;
  return to && verb.slice(0, -1) + to;
};
const onto = (stem: string | undefined, endings: string): string[][] => (stem === undefined ? [] : [endings.split(' ').map((e) => stem + e)]);
/** する has no letters of its own before it, so its stem is what a noun leaves: 勉強, or nothing. */
const suruStem = (verb: string): string | undefined => (verb.endsWith('する') ? verb.slice(0, -2) : undefined);

const say = (entry: string, kana: string, meaning: string, from?: ModelVerb['from']): ModelVerb => ({ entry, meaning, ...(kana ? { kana } : {}), ...(from ? { from } : {}) });
const TABERU = say('食べる', 'たべる', 'to eat');
const MIRU = say('見る', 'みる', 'to see, to watch');
const KAKU = say('書く', 'かく', 'to write');
const NOMU = say('飲む', 'のむ', 'to drink');
const SURU = say('する', '', 'to do');
const BENKYOU = say('勉強する', 'べんきょうする', 'to study');

/** The three groups of a form made one way for each: what is added after る, to which row of a う verb, and to し. */
const three = (ru: { endings: string; rule: string }, u: { row: Row; endings: string; rule: string }, suru: { stem: string; endings: string; rule: string }): readonly VerbGroup[] => [
  { id: 'る', name: 'る verbs', one: 'a る verb', make: (verb) => onto(cut(verb, 'る'), ru.endings), rule: ru.rule, models: [TABERU, MIRU] },
  { id: 'う', name: 'う verbs', one: 'a う verb', make: (verb) => onto(moved(verb, u.row), u.endings), rule: u.rule, models: [KAKU, NOMU] },
  { id: 'する', name: 'する verbs', one: 'a する verb', make: (verb) => { const s = suruStem(verb); return onto(s === undefined ? undefined : s + suru.stem, suru.endings); }, rule: suru.rule, models: [SURU, BENKYOU] },
];

/** う verbs' て form, by the kana they end in. */
const te = (id: string, kana: Readonly<Record<string, string>>, rule: string, models: readonly ModelVerb[]): VerbGroup => ({
  id, name: `う verbs in ${Object.keys(kana).join(', ')}`, one: `a う verb in ${Object.keys(kana).join(', ')}`, rule, models,
  make: (verb) => { const to = kana[verb.slice(-1)]; return to && verb.length > 1 ? [[verb.slice(0, -1) + to]] : []; },
});

/** A form made from another of the verb's own by changing how it ends. */
const from = (key: string, ...changes: readonly [string, string][]) => (_: string, at: FormAt): string[][] =>
  at(key).flatMap((f) => { const c = changes.find(([end]) => f.endsWith(end)); return c ? [[f.slice(0, -c[0].length) + c[1]]] : []; });
const TE = 'te-form · plain';
const MASU = 'polite · present';

export const JAPANESE: TenseGroups = {
  polite: three(
    { endings: 'ます ました ません ませんでした', rule: 'Take off る and add ます. Most verbs in -eru and -iru are る verbs, but not all: 切る and 入る are う verbs.' },
    { row: 'i', endings: 'ます ました ません ませんでした', rule: 'The last kana moves from the う row to the い row, then ます goes on: く to き, む to み, う to い.' },
    { stem: 'し', endings: 'ます ました ません ませんでした', rule: 'する turns into し before ます. A noun in front of it stays as it is.' },
  ),
  'te-form': [
    { id: 'る', name: 'る verbs', one: 'a る verb', make: (verb) => onto(cut(verb, 'る'), 'て'), rule: 'Take off る and add て.', models: [TABERU, MIRU] },
    te('って', { う: 'って', つ: 'って', る: 'って' }, 'う verbs that end in う, つ or る have って in its place.', [say('買う', 'かう', 'to buy'), say('待つ', 'まつ', 'to wait'), say('帰る', 'かえる', 'to go home')]),
    te('んで', { む: 'んで', ぶ: 'んで', ぬ: 'んで' }, 'う verbs that end in む, ぶ or ぬ have んで in its place.', [NOMU, say('遊ぶ', 'あそぶ', 'to play'), say('死ぬ', 'しぬ', 'to die')]),
    te('いて', { く: 'いて', ぐ: 'いで' }, 'く turns into いて, and ぐ into いで. 行く is the one exception: 行って.', [KAKU, say('泳ぐ', 'およぐ', 'to swim')]),
    te('して', { す: 'して' }, 'す turns into して.', [say('話す', 'はなす', 'to talk'), say('出す', 'だす', 'to take out')]),
    { id: 'する', name: 'する verbs', one: 'a する verb', make: (verb) => onto(suruStem(verb), 'して'), rule: 'する turns into して.', models: [SURU, BENKYOU] },
  ],
  past: [{
    id: 'all', name: '', one: 'a regular verb', make: from(TE, ['て', 'た'], ['で', 'だ']),
    rule: 'Take the て form and change て to た, or で to だ. This works for every verb.',
    models: [say('食べる', 'たべる', 'to eat', { [TE]: '食べて' }), say('飲む', 'のむ', 'to drink', { [TE]: '飲んで' }), say('書く', 'かく', 'to write', { [TE]: '書いて' })],
  }],
  negative: three(
    { endings: 'ない なかった', rule: 'Take off る and add ない. The past is なかった.' },
    { row: 'a', endings: 'ない なかった', rule: 'The last kana moves to the あ row, then ない goes on: く to か, む to ま. A verb in う has わ: 買う, 買わない.' },
    { stem: 'し', endings: 'ない なかった', rule: 'する turns into し before ない.' },
  ),
  desire: [{
    id: 'all', name: '', one: 'a regular verb', make: from(MASU, ['ます', 'たい']),
    rule: 'Take the ます form and put たい in place of ます. This works for every verb.',
    models: [say('食べる', 'たべる', 'to eat', { [MASU]: '食べます' }), say('飲む', 'のむ', 'to drink', { [MASU]: '飲みます' }), say('する', '', 'to do', { [MASU]: 'します' })],
  }],
  // The Forms field's order: the polite one, then the plain.
  volitional: [
    { id: 'る', name: 'る verbs', one: 'a る verb', make: (verb) => onto(cut(verb, 'る'), 'ましょう よう'), rule: 'Take off る and add ましょう, or よう with friends.', models: [TABERU, MIRU] },
    { id: 'う', name: 'う verbs', one: 'a う verb', make: (verb) => { const [i, o] = [moved(verb, 'i'), moved(verb, 'o')]; return i && o ? [[`${i}ましょう`, `${o}う`]] : []; }, rule: 'The polite form is the ます form with ましょう in place of ます. With friends, the last kana moves to the お row and う goes on: 飲む, 飲もう.', models: [KAKU, NOMU] },
    { id: 'する', name: 'する verbs', one: 'a する verb', make: (verb) => onto(suruStem(verb), 'しましょう しよう'), rule: 'する gives しましょう, or しよう with friends.', models: [SURU, BENKYOU] },
  ],
  conditional: [
    { id: 'る', name: 'る verbs', one: 'a る verb', make: (verb) => onto(cut(verb, 'る'), 'たら れば'), rule: 'For たら, add ら to the plain past. For ば, take off る and add れば.', models: [TABERU, MIRU] },
    { id: 'う', name: 'う verbs', one: 'a う verb', make: (verb, at) => { const e = moved(verb, 'e'); return e ? at('past · plain').map((p) => [`${p}ら`, `${e}ば`]) : []; }, rule: 'For たら, add ら to the plain past. For ば, the last kana moves to the え row and ば goes on: 飲む, 飲めば.', models: [say('書く', 'かく', 'to write', { 'past · plain': '書いた' }), say('飲む', 'のむ', 'to drink', { 'past · plain': '飲んだ' })] },
    { id: 'する', name: 'する verbs', one: 'a する verb', make: (verb) => onto(suruStem(verb), 'したら すれば'), rule: 'する gives したら and すれば.', models: [SURU, BENKYOU] },
  ],
  causative: three(
    { endings: 'させる', rule: 'Take off る and add させる.' },
    { row: 'a', endings: 'せる', rule: 'The last kana moves to the あ row, then せる goes on: く to か, む to ま. A verb in う has わ.' },
    { stem: 'さ', endings: 'せる', rule: 'する turns into させる.' },
  ),
};
