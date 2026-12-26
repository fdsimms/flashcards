import { describe, expect, it } from 'vitest';
import { GRAMMAR_POINTS, type GrammarPointInfo } from '../../src/core/grammar';
import type { Language } from '../../src/reader/api';
import { COURSES, courseKey } from '../../src/tools/courses';
import { frameSaying } from '../../src/tools/frames';
import { framesOfPoint } from '../../src/tools/grammarCards';
import { SAID_AS } from '../support/saidAs';

/**
 * What a grammar lesson may take on (`.claude/rules/grammar-lessons.md`): it asks every word it is named for, explains few it
 * never asks, and says no word its course hasn't taught. A lesson once taught six place words and asked two, and nothing on
 * the page or in the catalog showed it. A lesson that fails here needs a sentence for the word (a pattern naming it,
 * frames.ts), or the word taken out, into a lesson of its own.
 */

/** Most words one lesson teaches, and most it may explain without asking. Close words learned together get mixed up. */
const MOST_WORDS = 3;

/** Lessons whose names give an example ("Calling someone (mamo, Aniu)", "il est parti"), which any other word shows as well, or the ending of the word in the gap (ます). */
const NAMED_BY_EXAMPLE: readonly string[] = ['th.classifiers', 'pl.vocative', 'es.plural', 'es.reflexive', 'fr.reflexive', 'fr.passe_etre', 'de.plural', 'de.separable', 'de.reflexive', 'nb.reflexive', 'nb.double_definite', 'ja.masu', 'ja.te_iru', 'ja.tai', 'ja.masenka', 'ja.adjective_negative', 'ja.relative', 'el.reflexive', 'el.vocative'];

/** What every Thai sentence ends with, added to each as it's asked, so no pattern has it. */
const THAI_ENDINGS: readonly string[] = ['ครับ', 'ค่ะ'];

/** Lessons that explain more words than they ask, and why each may. */
const EXPLAINS_MORE: Readonly<Record<string, string>> = {
  'th.think_that': 'The verbs ว่า comes after are words of their own, and the lesson is on ว่า.',
  'ru.possessive': 'They are ваш, and его, её and их, which never change.',
  'el.tha': 'They are the irregular verbs with θα, and the times that go with it.',
  'pl.possessive': 'They are the other forms of mój, twój and nasz, and jego, jej and ich, which never change.',
};

const lower = (text: string) => text.toLowerCase();

/** Everything a point's sentences say besides the word in the gap (unless the gap's words are the pattern's own, as in "Мне холодно"), in each gender and for either speaker, and the form they ask for (Japanese's たい is the gap's own ending). */
function said(point: GrammarPointInfo): string {
  const language = point.language as Language;
  return lower(framesOfPoint(language, point.id, true).flatMap((id) => {
    const { pattern, form } = frameSaying(language, id)!;
    return [form, pattern.text, pattern.withObject?.text, pattern.counted?.text, ...(pattern.names ?? []).map((n) => n.text), ...Object.values(pattern.genders ?? {}).map((g) => g?.text), ...Object.values(pattern.speakers ?? {}).map((s) => s?.text)];
  }).join(' ; '));
}

/** Whether `text` says `word`: as a word of its own, where the language writes spaces (pani doesn't say pan). */
const says = (text: string, word: string, language: string): boolean =>
  UNSPACED.includes(language) ? text.includes(word) : text.split(/[^\p{L}\p{M}'-]+/u).some((_, i, all) => all.slice(i, i + word.split(' ').length).join(' ') === word);

/** The words of the language in a point's name, each one its explanation has in bold. */
function namedWords(point: GrammarPointInfo): string[] {
  const bold = new Set([...point.explanation.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => lower(m[1])));
  return point.name.split(/[\s,()]+/).map(lower).filter((w) => w && bold.has(w));
}

/** The words its explanation gives with their meaning, "**ใต้** (under)", that no sentence of it asks. */
const explainedOnly = (point: GrammarPointInfo): string[] =>
  [...new Set([...point.explanation.matchAll(/\*\*([^*]+)\*\* \([^)]+\)/g)].map((m) => lower(m[1])))].filter((w) => !says(said(point), w, point.language));

type CourseLanguage = 'de' | 'el' | 'es' | 'fr' | 'ja' | 'nb' | 'pl' | 'ru' | 'th';

/** Written with no spaces between words, so a word ends where the next one starts. */
const UNSPACED: readonly string[] = ['th', 'ja'];

/**
 * Small words no unit teaches: grammar, learned from the lesson that is for them. Not a place for a word with a meaning of
 * its own (in, to look for): those are taught as words, before the lesson or with it.
 */
const SMALL_WORDS: Readonly<Record<CourseLanguage, readonly string[]>> = {
  de: ['der', 'die', 'das', 'den', 'dem', 'ein', 'eine', 'einen', 'einem', 'einer', 'im', 'zum', 'zur', 'würde', 'hatte'],
  el: [
    'ο', 'η', 'το', 'οι', 'τα', 'τον', 'την', 'του', 'της', 'τους', 'τις', 'ένας', 'μια', 'ένα', 'έναν', 'στον', 'στην', 'στο', 'μου', 'σου', 'μας', 'με', 'να', 'θα', 'δεν', 'μην',
  ],
  es: ['el', 'la', 'un', 'una', 'los', 'las', 'me', 'te', 'se', 'lo', 'al', 'del', 'aquel', 'he', 'has', 'había'],
  // Before a vowel they are l', n', c' and qu'. "Elle est déjà _e" leaves an e of its own.
  fr: ['le', 'l', 'la', 'les', 'un', 'des', 'du', 'au', 'aux', 'ne', 'n', 'pas', 'y', 'en', 'ce', 'c', 'qu', 'e'],
  ja: [
    'は', 'が', 'を', 'に', 'で', 'と', 'も', 'の', 'な', 'か', 'ね', 'から', 'まで', 'より', 'です', 'だ', 'ので', 'でしょう', 'なければなりません', 'なければならない', 'なくてもいいです', 'いけません', 'ではありません',
    'ほう', 'こと', 'つもり', 'ために', 'みて', 'しまいました', 'すぎます', 'そう', '方',
  ],
  nb: ['en', 'ei', 'et', 'å', 'det', 'den', 'dette'],
  pl: ['czy', 'to', 'czyj', 'o', 'za', 'się', 'on', 'by', 'najbardziej'],
  ru: ['у', 'о', 'бы', 'по', 'или'],
  th: [
    'นี่', 'คือ', 'ไหม', 'หรือเปล่า', 'ก็ได้', 'นะ', 'จะ', 'ได้', 'กำลัง', 'แล้ว', 'ตั้งแต่', 'กัน', 'เถอะ', 'เกินไป', 'จัง', 'ยัง', 'ต้อง', 'ให้', 'หน่อย', 'เคย', 'ไหว',
    'ที่สุด', 'ที่', 'กว่า', 'ถ้า', 'ว่า', 'กับ', 'เพราะ', 'มัน', 'โดน', 'ตอนที่', 'นี้', 'นั้น', 'โน้น',
  ],
};

/** A form of a word, as a sentence has it, and the word its course teaches. Thai's words don't change. */
const FORMS: Readonly<Record<string, string>> = {
  jest: 'być', 'są': 'być', 'będzie': 'być', 'poproszę': 'proszę', 'lubię': 'lubić', mam: 'mieć', masz: 'mieć', ma: 'mieć', mamy: 'mieć', szukam: 'szukać', 'myślę': 'myśleć',
  rozmawiamy: 'rozmawiać', 'idę': 'iść', 'jadę': 'jechać', 'tęsknię': 'tęsknić', 'interesuję się': 'interesować się', pomagam: 'pomagać', ufam: 'ufać', 'wezmę': 'wziąć',
  'zostaję': 'zostawać', 'muszę': 'musieć', domu: 'dom', 'kawę': 'kawa', 'możemy': 'móc', 'oszczędzam': 'oszczędzać',
  soy: 'ser', eres: 'ser', es: 'ser', son: 'ser', 'está': 'estar', estoy: 'estar', tengo: 'tener', tienes: 'tener', gusta: 'gustar', gustan: 'gustar', quiero: 'querer', cuesta: 'costar', voy: 'ir', creo: 'creer',
  llamando: 'llamar', 'extraño': 'extrañar', llevo: 'llevar', esta: 'este', esa: 'ese', nuestra: 'nuestro', nueva: 'nuevo', puede: 'poder', podemos: 'poder', ahorrando: 'ahorrar', duele: 'doler', duelen: 'doler', quedo: 'quedarse', 'llamó': 'llamar',
  espero: 'esperar', aviso: 'avisar', 'gustaría': 'gustar',
  bin: 'sein', bist: 'sein', ist: 'sein', sind: 'sein', habe: 'haben', hast: 'haben', mag: 'mögen', 'möchte': 'mögen', 'möchtest': 'mögen', nehme: 'nehmen', helfe: 'helfen', gehe: 'gehen', fahre: 'fahren', kostet: 'kosten', glaube: 'glauben', muss: 'müssen',
  kann: 'können', 'können': 'können', darf: 'dürfen', spare: 'sparen', 'gefällt': 'gefallen', tut: 'wehtun', tun: 'wehtun', weh: 'wehtun', bleibe: 'bleiben', komme: 'kommen', hoffe: 'hoffen', rief: 'anrufen', an: 'anrufen', sage: 'bescheid sagen', bescheid: 'bescheid sagen',
  meine: 'mein', meinem: 'mein', meiner: 'mein', deine: 'dein', unsere: 'unser', diesen: 'dieser', diese: 'dieser', dieses: 'dieser', neuen: 'neu', neue: 'neu', neues: 'neu', keinen: 'kein', keine: 'kein', gibt: 'es gibt', werde: 'werden',
  меня: 'я', мне: 'я', тебя: 'ты', тебе: 'ты', вас: 'вы', нас: 'мы', люблю: 'любить', говорим: 'говорить', думаю: 'думать', иду: 'идти', еду: 'ехать', хожу: 'ходить', езжу: 'ездить', работаю: 'работать',
  интересуюсь: 'интересоваться', помогаю: 'помогать', звоню: 'звонить', скучаю: 'скучать', возьму: 'взять', стоит: 'стоить', буду: 'быть', будет: 'быть', болит: 'болеть', болят: 'болеть',
  остаюсь: 'оставаться', коплю: 'копить', можем: 'мочь',
  είσαι: 'είμαι', είναι: 'είμαι', έχεις: 'έχω', κι: 'και', αρέσουν: 'μου αρέσει', θέλεις: 'θέλω', κάνει: 'κάνω', αυτό: 'αυτός', αυτόν: 'αυτός', καινούργιο: 'καινούργιος', μπορούμε: 'μπορώ', μείνω: 'μένω',
  πονάει: 'πονάω', πονάνε: 'πονάω', μένα: 'εγώ', καφέ: 'καφές', τηλεφώνησε: 'τηλεφωνώ', πω: 'λέω', καταλάβεις: 'καταλαβαίνω', χρόνο: 'χρόνος',
};

/** French's, kept apart since several are spelled like another course's words (a, es, ma). */
const FRENCH_FORMS: Readonly<Record<string, string>> = {
  j: 'je', moi: 'je', te: 'tu', suis: 'être', 'êtes': 'être', est: 'être', sont: 'être', ai: 'avoir', as: 'avoir', a: 'avoir', 'ai mal': 'avoir mal',
  aime: 'aimer', aimerais: 'aimer', veux: 'vouloir', voudrais: 'vouloir', vais: 'aller', vas: 'aller', va: 'aller', 'à côté du': 'à côté de', pense: 'penser', prends: 'prendre', 'coûte': 'coûter',
  peut: 'pouvoir', peux: 'pouvoir', 'économise': 'économiser', cherche: 'chercher', jours: 'jour', reste: 'rester', dois: 'devoir', "s'il te plaît": "s'il vous plaît", 'appelé': 'appeler', 'préviens': 'prévenir',
};
/** Norwegian's, kept apart for the same reason (er, har). */
const NORWEGIAN_FORMS: Readonly<Record<string, string>> = {
  er: 'være', var: 'være', har: 'ha', hadde: 'ha', liker: 'like', tror: 'tro', 'håper': 'håpe', skal: 'skulle', vil: 'ville', kan: 'kunne', 'må': 'måtte', kommer: 'komme', tar: 'ta', koster: 'koste',
  'leter etter': 'lete etter', godt: 'god', sparer: 'spare', blir: 'bli', sier: 'si', ringte: 'ringe', pleier: 'pleie', pleide: 'pleie', planlegger: 'planlegge', 'legger meg': 'legge seg', nye: 'ny', bordet: 'bord', stranden:
  'strand',
};
/** Japanese's: the verbs of its patterns, each in the form a pattern has it in. は before い would be read as はい. */
const JAPANESE_FORMS: Readonly<Record<string, string>> = {
  'います': 'いる', 'いました': 'いる', 'いません': 'いる', 'あります': 'ある', 'ありません': 'ある', 'ありました': 'ある', 'あれば': 'ある', '行きます': '行く', '行きたい': '行く', '行った': '行く', '住んで': '住む', '待って': '待つ',
  '歩いて': '歩く', '働いて': '働く', '知って': '知る', '思います': '思う', '教えます': '教える', '分かります': '分かる', '疲れました': '疲れる', 'かかります': 'かかる', '貯金して': '貯金する', 'できます': 'できる', 'できません': 'できる',
  'あげます': 'あげる', 'くれて': 'くれる', 'もらえます': 'もらう', 'ありがとう': 'ありがとうございます', 'はいくら': 'いくら', 'はいけません': 'いけません',
};
const formsOf = (language: CourseLanguage) => (language === 'fr' ? FRENCH_FORMS : language === 'nb' ? NORWEGIAN_FORMS : language === 'ja' ? JAPANESE_FORMS : FORMS);

/** The words of a sentence, each as its course teaches it: the longest word or phrase known from where the last one ended. One that isn't known comes as it is. */
function wordsOf(sentence: string, language: CourseLanguage, taught: ReadonlySet<string>): string[] {
  const known = [...new Set([...taught, ...SMALL_WORDS[language], ...(language === 'th' ? [] : Object.keys(formsOf(language)))])].sort((a, b) => b.length - a.length);
  const ends = (rest: string, w: string) => UNSPACED.includes(language) || !/^\p{L}/u.test(rest.slice(w.length));
  const found: string[] = [];
  for (let rest = lower(sentence).replace(/^[^\p{L}]+/u, ''); rest;) {
    const word = known.find((w) => rest.startsWith(w) && ends(rest, w)) ?? /^[\p{L}\p{M}]+/u.exec(rest)![0];
    // A word its own course teaches is itself, whatever it's a form of (German's es).
    found.push(taught.has(word) ? word : formsOf(language)[word] ?? word);
    rest = rest.slice(word.length).replace(/^[^\p{L}]+/u, '');
  }
  return found;
}

const lessons = GRAMMAR_POINTS.filter((p) => framesOfPoint(p.language as Language, p.id, false).length > 0);

describe('a grammar lesson', () => {
  it('asks every word it is named for', () => {
    const never = lessons.filter((p) => !NAMED_BY_EXAMPLE.includes(p.id)).map((p) => [p.id, namedWords(p).filter((w) => !THAI_ENDINGS.includes(w) && !says(said(p), SAID_AS[w] ?? w, p.language))] as const).filter(([, words]) => words.length > 0);
    expect(Object.fromEntries(never)).toEqual({});
  });

  it('explains few words it never asks', () => {
    // A lesson on a form (a tense, a case) lists endings and irregulars, which is what it is for.
    const more = lessons.filter((p) => p.wordNamed && explainedOnly(p).length > MOST_WORDS).map((p) => p.id);
    expect(more).toEqual(Object.keys(EXPLAINS_MORE));
  });

  it('says only words its course has taught by then', () => {
    const untaught = Object.entries(COURSES).flatMap(([language, units]) => units!.flatMap((unit, n) => {
      const taught = new Set(units!.slice(0, n + 1).flatMap((u) => u.words.map(([w]) => courseKey(w))));
      const later = new Set(units!.slice(n + 1).flatMap((u) => u.words.map(([w]) => courseKey(w))));
      return unit.points.flatMap((id) => {
        const words = [...new Set(framesOfPoint(language as Language, id, true).flatMap((f) => {
          const { pattern } = frameSaying(language as Language, f)!;
          return wordsOf(`${pattern.text} ${pattern.counted?.text ?? ''}`, language as CourseLanguage, new Set([...taught, ...later]));
        }))].filter((w) => !taught.has(w) && !SMALL_WORDS[language as CourseLanguage].includes(w));
        return words.length ? [[id, words] as const] : [];
      });
    }));
    // Teach the word in the lesson's unit or an earlier one. A form of a word goes in FORMS, and a word the lesson itself is for in SMALL_WORDS.
    expect(Object.fromEntries(untaught)).toEqual({});
  });

  it('waits for no more words than one lesson teaches', () => {
    expect(GRAMMAR_POINTS.filter((p) => p.words.length > MOST_WORDS).map((p) => p.id)).toEqual([]);
  });
});
