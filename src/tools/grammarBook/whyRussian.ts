import type { CaseName } from './types';
import { after, before, digitsTake, lower, quoted, type Reason, type TappedForm, type WhyWords } from './whySentence';

/** What a Russian sentence says of why a noun is in its case, where the server's helper doesn't: what isn't there, a number, a comparison, someone who was or became something, and whoever feels or needs it. */

/** A word that goes with the noun and takes its case (моего, новых, новым), so it's looked past to find what governs both. */
const AGREES: Partial<Record<CaseName, RegExp>> = { genitive: /(ого|его|ой|ей|ых|их)$/, instrumental: /(ым|им|ой|ей|ими|ыми)$/ };
const MANY = new Set(['пять', 'шесть', 'семь', 'восемь', 'девять', 'десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'тысяча', 'тысячу', 'тысячи', 'тысяч']);
const FEW = new Set(['два', 'две', 'три', 'четыре', 'оба', 'обе', 'полтора', 'полторы']);
const AMOUNTS = new Set(['много', 'немного', 'мало', 'сколько', 'несколько', 'столько', 'килограмм', 'литр', 'стакан', 'чашка', 'чашку', 'бутылка', 'бутылку', 'кусок', 'пачка', 'пачку', 'половина', 'половину']);
/** Больше and меньше are left out: they also say how much ("больше воды"), and which it is takes the sentence. */
const COMPARED = new Set(['старше', 'младше', 'моложе', 'выше', 'ниже', 'лучше', 'хуже', 'дороже', 'дешевле', 'быстрее', 'медленнее', 'сильнее', 'умнее', 'красивее', 'интереснее', 'важнее', 'длиннее', 'короче', 'легче', 'раньше', 'позже']);
const TO_BE = new Set(['быть', 'был', 'была', 'было', 'были', 'буду', 'будешь', 'будет', 'будем', 'будете', 'будут', 'стать', 'стал', 'стала', 'стало', 'стали', 'стану', 'станешь', 'станет', 'станем', 'станете', 'станут']);
const WORKS = new Set(['работать', 'работаю', 'работаешь', 'работает', 'работаем', 'работаете', 'работают', 'работал', 'работала', 'работали']);
/** In the instrumental to say when, whatever verb is beside them ("Он был дома вечером"). */
const WHEN = new Set(['утром', 'днем', 'вечером', 'ночью', 'летом', 'зимой', 'весной', 'осенью']);
const NEEDS = new Set(['надо', 'нужно', 'можно', 'нельзя', 'пора', 'нужен', 'нужна', 'нужны']);
const FEELS = new Set(['холодно', 'жарко', 'тепло', 'скучно', 'грустно', 'весело', 'интересно', 'трудно', 'легко', 'плохо', 'хорошо', 'страшно', 'приятно', 'больно', 'жаль', 'стыдно']);
const AGE = new Set(['лет', 'год', 'года']);

/** ё as е, as most texts print it. */
const said = (s: string) => s.replace(/ё/g, 'е');

/** Нет, не было and не будет, by the word just before the noun and the one before that. */
const NOT_THERE: Readonly<Record<string, string>> = { было: '"there wasn\'t"', будет: '"there won\'t be"' };

function russianReason(name: CaseName, t: TappedForm): Reason | undefined {
  const words = before(t).map(said);
  const next = after(t).map(said);
  // Много and немного only look like an adjective in -ого.
  const at = words.findIndex((w) => (AMOUNTS.has(w) || !AGREES[name]?.test(w)) && !(name === 'instrumental' && /^(очень|не|уже|еще)$/.test(w)));
  const near = at < 0 ? undefined : words[at];
  if (name === 'genitive') {
    if (near === 'нет' || (!words.length && next[0] === 'нет')) return { reason: '**Нет** ("there isn\'t" or "doesn\'t have") always takes the genitive.', page: 'ru.there_isnt' };
    if (near && NOT_THERE[near] && words[at + 1] === 'не') return { reason: `${quoted(`не ${near}`)} (${NOT_THERE[near]}) always takes the genitive.`, page: 'ru.there_isnt' };
    if (near && (MANY.has(near) || digitsTake(near) === 'many')) return { reason: 'After five and up, what you count is in the genitive plural.', page: 'ru.numbers' };
    if (near && (FEW.has(near) || digitsTake(near) === 'few')) return { reason: 'After two, three and four, the noun is in the genitive singular.', page: 'ru.numbers' };
    if (near && AMOUNTS.has(near)) return { reason: `${quoted(near)} says how much or how many, so what comes after it is in the genitive.`, page: 'ru.numbers' };
    if (near && COMPARED.has(near)) return { reason: `After ${quoted(near).toLowerCase()}, the genitive is who or what you're comparing with.`, page: 'ru.comparative' };
  }
  if (name === 'instrumental' && near && !WHEN.has(said(lower(t.word)))) {
    if (TO_BE.has(near)) return { reason: `What someone was, will be or became comes after **${near}** in the instrumental.`, page: 'ru.to_be' };
    if (WORKS.has(near)) return { reason: `What someone works as comes after **${near}** in the instrumental.`, page: 'ru.instrumental' };
  }
  if (name === 'dative') {
    const follows = next[0] ?? '';
    if (NEEDS.has(follows)) return { reason: `Before **${follows}**, the dative is who needs it, or who it's allowed or time for.`, page: 'ru.impersonal' };
    if (FEELS.has(follows)) return { reason: `Before **${follows}**, the dative is who feels it.`, page: 'ru.feel' };
    if (next.slice(1, 4).some((w) => AGE.has(w)) && (MANY.has(follows) || FEW.has(follows) || /^(\d+|один)$/.test(follows))) return { reason: 'To say how old someone is, who it is goes in the dative.', page: 'ru.dative' };
  }
  return undefined;
}

export const RUSSIAN_WHY: WhyWords = {
  reason: russianReason,
  twoCases: {
    в: { prepositional: 'where something is', accusative: "where it's going, or a day of the week" },
    на: { prepositional: 'where something is', accusative: "where it's going" },
    за: { instrumental: '"behind", or what you go to get', accusative: '"in exchange for", or how long something takes' },
    под: { instrumental: 'where something is', accusative: "where it's going" },
    с: { instrumental: '"with"', genitive: '"from" or "off"' },
  },
  long: { во: 'в', ко: 'к', со: 'с', об: 'о', обо: 'о', подо: 'под', надо: 'над', передо: 'перед', изо: 'из', ото: 'от' },
};

/** Every word a reason can name, for the test that checks each has its stress (tests/tools/russian/stress.test.ts). */
export const RUSSIAN_WHY_LINES: readonly string[] = [...[AMOUNTS, COMPARED, TO_BE, WORKS, NEEDS, FEELS].flatMap((set) => [...set]), ...Object.keys(NOT_THERE).map((w) => `не ${w}`)];
