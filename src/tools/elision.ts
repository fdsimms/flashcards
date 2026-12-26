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
 *   consonant (we Francji, we Wrocławiu). The few said so by habit alone (we Lwowie) aren't. W is na before a place that
 *   takes it (na poczcie, na lotnisku), learned noun by noun, so they are listed.
 * - Russian в is на before a noun that takes it (на почту, на вокзале), which is learned noun by noun, so they are listed.
 *   Otherwise в and с take an о before consonants that are hard to say after them: во before в or ф with another consonant,
 *   and before двор (во вторник, во Франции, во дворе); со before с, з, ш or ж with another consonant, щ, and вт, вс and
 *   the like (со студентом, со вторника). О is об before а, э, и, о and у (об урагане).
 * - Greek την, στην and μην lose their ν before β, γ, δ, ζ, θ, λ, μ, ν, ρ, σ, φ and χ (τη Δευτέρα, μη φύγεις), and keep it
 *   before a vowel, κ, π, τ, ξ, ψ and the pairs μπ, ντ and γκ. Τον, έναν and δεν always keep theirs.
 * - Norwegian i is på before a place that takes it (på kjøkkenet, på en skole, på Island), with or without its article. Learned
 *   place by place too, so they are listed.
 */
export function beforeWord(language: Language, before: string, word: string): string {
  if (language === 'fr') return VOWEL_SOUND.test(word) && !ASPIRATED_H.test(word) ? frenchBefore(before) : before;
  if (language === 'es') return STRESSED_A.test(word) ? spanishBefore(before) : before;
  if (language === 'pl' && /(?:^|\s)z $/i.test(before) && takesZe(word)) return before.replace(/(z) $/i, '$1e ');
  if (language === 'ru') return russianBefore(before, word);
  if (language === 'el') return LOSES_NU.test(word) ? before.replace(/(^|\s)(τη|στη|μη)ν $/i, '$1$2 ') : before;
  if (language === 'nb') return SAID_WITH_PAA.test(word) && !/vondt i $/.test(before) ? before.replace(/(^|\s)(i|I) ((?:en |ei |et )?)$/, (_, space, i, article) => `${space}${i === 'I' ? 'På' : 'på'} ${article}`) : before;
  if (language === 'pl' && /(?:^|\s)w $/i.test(before) && POLISH_NA.test(word)) return before.replace(/(^|\s)(w) $/i, (_, space, w) => `${space}${w === 'W' ? 'Na' : 'na'} `);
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

/** A Polish place said with na, not w, for being at it, in the locative. */
const POLISH_NA = /^(?:poczcie|dworcu|basenie|lotnisku|przystanku|peronie|stacji|plaży|stadionie|boisku|uniwersytecie|parkingu|targu|rynku|placu|cmentarzu)(?![a-ząćęłńóśźż])/i;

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

/** The start of a Greek word before which την, στην and μην drop their ν. */
const LOSES_NU = /^(?:[βδζθλρσφχ]|γ(?!κ)|μ(?!π)|ν(?!τ))/i;

/**
 * The slot's word, spelled for the words around it. Only Greek's changes:
 *
 * - A verb's form is written with its particle (να γράψω, θα γράψω), which goes in once: a sentence that says να, θα, μην, αν
 *   or ας itself, with or without a pronoun after it ("Θέλω να το _"), takes the form without its own.
 * - A word stressed on its third syllable from the end has a second accent before a possessive (το τηλέφωνό μου).
 */
export function wordAsSaid(language: Language, before: string, word: string, after: string): string {
  if (language !== 'el') return word;
  const verb = /(?:^|\s)(?:να|θα|μην|αν|ας)(?: (?:το|τον|την))? $/i.test(before) ? word.replace(/^(?:να|θα) /, '') : word;
  return /^ (?:μου|σου|του|της|μας|σας|τους)(?![\p{L}])/u.test(after) ? withSecondAccent(verb) : verb;
}

/** A Greek vowel sound: two letters read as one, or one letter. An accent on the first of two letters keeps them apart (ρολόι). */
const GREEK_VOWEL = /α[ιίυύ]|ε[ιίυύ]|ο[ιίυύ]|υ[ιί]|[αάεέηήιίϊΐοόυύϋΰωώ]/gi;
const ACCENTED = /[άέήίΐόύΰώ]/i;
const ACCENT: Readonly<Record<string, string>> = { α: 'ά', ε: 'έ', η: 'ή', ι: 'ί', ο: 'ό', υ: 'ύ', ω: 'ώ' };
/** Words whose ι isn't a syllable of its own though it's written as one, so they are stressed on the second from the end: a feminine in -ια (αρρώστια), and a few more. */
const ONE_SYLLABLE_IA = /[βγδζθκλμνξπρστφχψ]ια$|^(?:ήλι(?:ος|ου?|ε)|έγνοια|φτώχεια)$/i;

/** A Greek word as it is before a possessive: with an accent on its last syllable as well, when the first is on the third from the end. */
export function withSecondAccent(word: string): string {
  const start = word.lastIndexOf(' ') + 1;
  const vowels = [...word.slice(start).matchAll(GREEK_VOWEL)];
  const last = vowels[vowels.length - 1];
  if (vowels.length < 3 || !ACCENTED.test(vowels[vowels.length - 3][0]) || ONE_SYLLABLE_IA.test(word.slice(start))) return word;
  const at = start + last.index + last[0].length - 1;
  return word.slice(0, at) + (ACCENT[word[at]] ?? word[at]) + word.slice(at + 1);
}
