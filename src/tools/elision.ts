import type { Language } from '../reader/api';

/**
 * A pattern's words before the slot, spelled for the word that follows them: some short words change before some sounds,
 * and a pattern is written with the plain one. Every place that puts a word after a pattern's own goes through here.
 *
 * - French le, la, de, je and ne drop their vowel before a vowel or a mute h (l'ananas, l'heure; "Je viens d'arriver"),
 *   and there du is de l', au is à l', ce is cet, and ma, ta and sa are mon, ton and son (mon amie). A noun with an
 *   aspirated h keeps them (le haricot, la hanche), and those are listed.
 * - Spanish la and una are el and un before a feminine noun that starts with a stressed a (el agua, un hambre), so a la is al
 *   and de la is del. Which those are is listed: nothing in the spelling tells agua from amiga.
 * - Polish z and w take an e before consonants that are hard to say after them: ze before s, z, sz, rz and the like with
 *   another consonant, and before ws and wz (ze sprzedawcą, ze Szwecji, ze wsi); we before w or f with another
 *   consonant (we Francji, we Wrocławiu). The few said so by habit alone (we Lwowie) aren't.
 * - Russian в is на before a noun that takes it (на почту, на вокзале), which is learned noun by noun, so they are listed.
 *   Otherwise в and с take an о before consonants that are hard to say after them: во before в or ф with another consonant,
 *   and before двор (во вторник, во Франции, во дворе); со before с, з, ш or ж with another consonant, щ, and вт, вс and
 *   the like (со студентом, со вторника). О is об before а, э, и, о and у (об урагане).
 * - Norwegian i is på before a place that takes it (på kjøkkenet, på en skole, på Island), with or without its article. Learned
 *   place by place too, so they are listed.
 */
export function beforeWord(language: Language, before: string, word: string): string {
  if (language === 'fr') return VOWEL_SOUND.test(word) && !ASPIRATED_H.test(word) ? frenchBefore(before) : before;
  if (language === 'es') return STRESSED_A.test(word) ? spanishBefore(before) : before;
  if (language === 'pl' && /(?:^|\s)z $/i.test(before) && takesZe(word)) return before.replace(/(z) $/i, '$1e ');
  if (language === 'ru') return russianBefore(before, word);
  if (language === 'nb') return SAID_WITH_PAA.test(word) && !/vondt i $/.test(before) ? before.replace(/(^|\s)(i|I) ((?:en |ei |et )?)$/, (_, space, i, article) => `${space}${i === 'I' ? 'På' : 'på'} ${article}`) : before;
  if (language === 'pl' && /(?:^|\s)w $/i.test(before) && /^[wf][^aeiouyąęó]/i.test(word)) return before.replace(/(w) $/i, '$1e ');
  return before;
}

const VOWEL_SOUND = /^[aeiouhàâæéèêëîïôœùûü]|^y(?![aeou])/i;
/** The everyday French nouns whose h keeps le and la whole. */
const ASPIRATED_H = /^(?:hache|haie|hall|halte|hamac|hamburger|hamster|hanche|handicap|hangar|haricot|harpe|hasard|haut|hauteur|haïr|hérisson|héros|hibou|hockey|homard|honte|hors|housse|hublot|huit|hurler|hutte)/i;

/** A French sentence's words as they are before a vowel. */
function frenchBefore(before: string): string {
  const changes: [RegExp, string][] = [
    [/(^|\s)(d)u $/i, "$1$2e l'"], [/(^|\s)au $/i, "$1à l'"], [/(^|\s)(c)e $/i, '$1$2et '], [/(^|\s)(?:nouveau) $/i, '$1nouvel '],
    [/(^|\s)(m|t|s)a $/i, '$1$2on '], [/(^|\s)([ldjnmts])[ea] $/i, "$1$2'"],
  ];
  const change = changes.find(([ending]) => ending.test(before));
  return change ? before.replace(change[0], change[1]) : before;
}

/** The everyday feminine Spanish nouns that start with a stressed a, said with el and un. */
const STRESSED_A = /^(?:agua|águila|ala|alba|alma|ancla|ansia|arma|arpa|aula|área|asma|habla|hacha|hada|hambre)$/i;

/** A Spanish sentence's words as they are before one of those. */
const spanishBefore = (before: string): string =>
  before.replace(/(^|\s)a la $/i, '$1al ').replace(/(^|\s)de la $/i, '$1del ').replace(/(^|\s)La $/, '$1El ').replace(/(^|\s)la $/, '$1el ').replace(/(^|\s)Una $/, '$1Un ').replace(/(^|\s)una $/, '$1un ');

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
/**
 * The places said with på, not i, for being in them. A compound goes by its last part (postkontoret, politistasjonen), so a word is
 * matched by its end, in any of its forms. Then the islands and the inland towns.
 */
const SAID_WITH_PAA = new RegExp(`(?:(?:${[
  'kjøkken', 'bad', 'toalett', 'soverom', 'hotellrom', 'gjesterom', 'loft', 'skole', 'universitet', 'jobb', 'kontor', 'fabrikk', 'verksted', 'gård', 'kino', 'teat(?:er|r)', 'kaf[ée]', 'restaurant', 'pub', '\\bbar(?!n)', 'hotell', 'hytte?',
  'marked', 'torg', 'kjøpesenter', 'treningssenter', 'apotek', 'bibliotek', 'muse(?:um)?', 'sykehus', 'stasjon', 'stadion', 'plass', 'strand', 'fjell', '(?<!inn)sjø', 'konsert', 'fest', 'tog', 'buss', 'fly', 'trikk', 'ferge', '[Tt]-bane',
].join('|')})(?:e?[nt]|a|e?r|e?ne)?|(?<![htl])øy(?:a|en|er|ene)?|Svalbard|Island|Grønland|Færøyene|Kypros|Malta|Kreta|Sicilia|Mallorca|Tenerife|Gran Canaria|Cuba|Jamaica|Hawaii|Bali|Sri Lanka|Madagaskar|Filippinene|Lillehammer|Hamar|Gjøvik|Røros|Kongsberg|Voss|Geilo)$`);
const RU_VOWEL = 'аеёиоуыэюя';
const HARD_AFTER_V = new RegExp(`^(?:[вф][^${RU_VOWEL}]|двор(?!е?ц))`, 'i');
const HARD_AFTER_S = new RegExp(`^(?:[сзшж][^${RU_VOWEL}]|щ|в[сткз])`, 'i');

function russianBefore(before: string, word: string): string {
  if (/(?:^|\s)в $/i.test(before)) return SAID_WITH_NA.test(word) ? before.replace(/в $/, 'на ').replace(/В $/, 'На ') : HARD_AFTER_V.test(word) ? before.replace(/(в) $/i, '$1о ') : before;
  if (/(?:^|\s)с $/i.test(before) && HARD_AFTER_S.test(word)) return before.replace(/(с) $/i, '$1о ');
  if (/(?:^|\s)о $/i.test(before) && /^[аэиоу]/i.test(word)) return before.replace(/(о) $/i, '$1б ');
  return before;
}
