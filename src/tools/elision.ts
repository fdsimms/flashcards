import type { Language } from '../reader/api';

/**
 * A pattern's words before the slot, spelled for the word that follows them: some short words change before some sounds,
 * and a pattern is written with the plain one. Every place that puts a word after a pattern's own goes through here.
 *
 * - French le, la and de drop their vowel before a vowel or a mute h (l'ananas, l'heure; "Je viens d'arriver"). An
 *   aspirated h (le héros) is rare in a deck's food and places, and isn't told apart.
 * - Polish z and w take an e before consonants that are hard to say after them: ze before s, z, sz, rz and the like with
 *   another consonant, and before ws and wz (ze sprzedawcą, ze Szwecji, ze wsi); we before w or f with another
 *   consonant (we Francji, we Wrocławiu). The few said so by habit alone (we Lwowie) aren't.
 * - Russian в is на before a noun that takes it (на почту, на вокзале), which is learned noun by noun, so they are listed.
 *   Otherwise в and с take an о before consonants that are hard to say after them: во before в or ф with another consonant,
 *   and before двор (во вторник, во Франции, во дворе); со before с, з, ш or ж with another consonant, щ, and вт, вс and
 *   the like (со студентом, со вторника). О is об before а, э, и, о and у (об урагане).
 */
export function beforeWord(language: Language, before: string, word: string): string {
  if (language === 'fr' && /(?:^|\s)[ld][ea] $/i.test(before) && /^[aeiouyhàâæéèêëîïôœùûü]/i.test(word)) return before.replace(/([lLdD])[ea] $/, "$1'");
  if (language === 'pl' && /(?:^|\s)z $/i.test(before) && takesZe(word)) return before.replace(/(z) $/i, '$1e ');
  if (language === 'ru') return russianBefore(before, word);
  if (language === 'pl' && /(?:^|\s)w $/i.test(before) && /^[wf][^aeiouyąęó]/i.test(word)) return before.replace(/(w) $/i, '$1e ');
  return before;
}

/** Whether z is said ze before a Polish word: sz and rz are one sound, so szef and rzeka don't, and szkoła does. */
function takesZe(word: string): boolean {
  if (/^w[sz]/i.test(word)) return true;
  const sound = /^(?:sz|rz|[sśzźż])/i.exec(word)?.[0];
  return !!sound && word.length > sound.length && !/^[aeiouyąęó]/i.test(word.slice(sound.length));
}

/**
 * The start of a Russian noun said with на, not в, for being at it and going to it: events, open places, and the few
 * buildings that go by habit (почта, вокзал). Matched in any case, so by what its forms share.
 */
const SAID_WITH_NA = new RegExp(`^(?:${[
  'почт[аеуы]', 'вокзал', 'рын(?:ок|к)', 'завод', 'фабрик', 'работ[аеуы]', 'станци', 'остановк', 'платформ', 'стадион', 'парковк', 'стоянк', 'заправк', 'дач[аеуи]', 'кухн', 'балкон', 'чердак', 'этаж',
  'улиц', 'площад', 'пляж', 'мор[еюя]', 'озер', 'рек[аеуи]$', 'остров', 'гор[уы]$', 'пол[ею]$', 'ферм', 'родин', 'север', 'юг', 'восток', 'запад', 'крыш', 'кладбищ', 'мост', 'берег',
  'концерт', 'вечеринк', 'встреч', 'урок', 'лекци', 'экзамен', 'экскурси', 'выставк', 'свадьб', 'матч', 'футбол', 'спектакл', 'прогулк', 'пересадк', 'праздник', 'завтрак', 'обед', 'ужин', 'солнц', 'такси',
].join('|')})`, 'i');
const RU_VOWEL = 'аеёиоуыэюя';
const HARD_AFTER_V = new RegExp(`^(?:[вф][^${RU_VOWEL}]|двор(?!е?ц))`, 'i');
const HARD_AFTER_S = new RegExp(`^(?:[сзшж][^${RU_VOWEL}]|щ|в[сткз])`, 'i');

function russianBefore(before: string, word: string): string {
  if (/(?:^|\s)в $/i.test(before)) return SAID_WITH_NA.test(word) ? before.replace(/в $/, 'на ').replace(/В $/, 'На ') : HARD_AFTER_V.test(word) ? before.replace(/(в) $/i, '$1о ') : before;
  if (/(?:^|\s)с $/i.test(before) && HARD_AFTER_S.test(word)) return before.replace(/(с) $/i, '$1о ');
  if (/(?:^|\s)о $/i.test(before) && /^[аэиоу]/i.test(word)) return before.replace(/(о) $/i, '$1б ');
  return before;
}
