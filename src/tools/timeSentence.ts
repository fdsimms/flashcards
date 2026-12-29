import type { Language } from '../reader/api';
import { greekRoman } from './greek/translit';
import { distinct, type Phrase } from './phrase';
import { sayPolishTime } from './polish/time';
import { russianTranslit } from './russian/translit';
import type { ClockTime } from './time';
import { TIME_SAYERS } from './tools';

/**
 * A time said inside a sentence, for Telling the time's In a sentence step. "is" is the time as it follows
 * the words for "it's" (Son las seis, Es ist sechs Uhr); "at" is the time as it follows a verb: the
 * preposition and any change the time takes with it (a las seis, o szóstej, в половине седьмого, 六時に).
 * The sentence for "at" is "The movie starts at 06:00." in each language, built around `at`.
 * Each language's time.ts says the time itself; this file only puts it after its words.
 */
export type TimeUse = 'is' | 'at';

/** What the English sentence says, shown on the card: the time is the clock's digits. */
export const TIME_SENTENCE_ENGLISH: Record<TimeUse, (clock: string) => string> = {
  is: (clock) => `It's ${clock}.`,
  at: (clock) => `The movie starts at ${clock}.`,
};

/** A word, or for a language not written in Latin letters, the word and its reading. */
type Part = string | readonly [text: string, roman: string];

interface Wrap {
  before?: Part;
  after?: Part;
  /** Between the written words: '' for Thai and Japanese. The reading always takes a space. */
  glue: string;
}

const textOf = (x: Part) => (typeof x === 'string' ? x : x[0]);
const romanOf = (x: Part) => (typeof x === 'string' ? x : x[1]);

/** `time` with words before and after it, its reading too where it has one. */
function wrap(time: Phrase, w: Wrap): Phrase {
  const text = [w.before && textOf(w.before), time.text, w.after && textOf(w.after)].filter((x): x is string => !!x).join(w.glue);
  const roman = time.roman === undefined ? undefined : [w.before && romanOf(w.before), time.roman, w.after && romanOf(w.after)].filter((x): x is string => !!x).join(' ');
  // A time said as its reading (Japanese) keeps it inside the sentence; the words round it are read as written, so は isn't read "ha".
  const say = time.say === undefined ? undefined : [w.before && textOf(w.before), time.say, w.after && textOf(w.after)].filter((x): x is string => !!x).join(w.glue);
  return { text, ...(say === undefined ? {} : { say }), ...(roman === undefined ? {} : { roman }), ...(time.note ? { note: time.note } : {}) };
}

interface Frames {
  /** The time after "it's", as a whole sentence. */
  is: (time: Phrase) => Phrase;
  /** The time after a verb for "at", as the phrase that goes in the sentence: with its preposition. */
  at: (time: Phrase) => Phrase;
  /** The movie sentence around that phrase. */
  movie: (at: Phrase) => Phrase;
}

/** Greek, its reading made from the text. */
const greek = (text: string, roman = greekRoman(text)): Phrase => ({ text, roman });

const FRAMES: Partial<Record<Language, Frames>> = {
  de: {
    is: (t) => wrap(t, { before: 'Es ist', glue: ' ' }),
    at: (t) => wrap(t, { before: 'um', glue: ' ' }),
    movie: (t) => wrap(t, { before: 'Der Film beginnt', glue: ' ' }),
  },
  fr: {
    is: (t) => wrap(t, { before: 'Il est', glue: ' ' }),
    at: (t) => wrap(t, { before: 'à', glue: ' ' }),
    movie: (t) => wrap(t, { before: 'Le film commence', glue: ' ' }),
  },
  es: {
    // Es la una, but Son las seis; mediodía and medianoche are singular too.
    is: (t) => wrap(t, { before: /^(la una|mediodía|medianoche)/.test(t.text) ? 'Es' : 'Son', glue: ' ' }),
    at: (t) => wrap(t, { before: 'a', glue: ' ' }),
    movie: (t) => wrap(t, { before: 'La película empieza', glue: ' ' }),
  },
  nb: {
    is: (t) => wrap(t, { before: 'Klokka er', glue: ' ' }),
    // The 12-hour clock has no klokka before midnatt: ved midnatt.
    at: (t) => (t.text === 'midnatt' ? wrap(t, { before: 'ved', glue: ' ' }) : wrap(t, { before: 'klokka', glue: ' ' })),
    movie: (t) => wrap(t, { before: 'Filmen begynner', glue: ' ' }),
  },
  el: {
    is: (t) => greek(`Είναι ${t.text}`),
    at: (t) => {
      // Noon and midnight take the article, not στις.
      if (t.text === 'μεσημέρι') return greek('το μεσημέρι');
      if (t.text === 'μεσάνυχτα') return greek('τα μεσάνυχτα');
      return greek(`${t.text.startsWith('μία') ? 'στη' : 'στις'} ${t.text}`);
    },
    movie: (t) => greek(`Η ταινία αρχίζει ${t.text}`),
  },
  ja: {
    is: (t) => wrap(t, { after: ['です', 'です'], glue: '' }),
    at: (t) => wrap(t, { after: ['に', 'に'], glue: '' }),
    movie: (t) => wrap(t, { before: ['映画は', 'えいがは'], after: ['始まります', 'はじまります'], glue: '' }),
  },
  th: {
    is: (t) => wrap(t, { before: ['ตอนนี้', 'dtaawn-níi'], glue: '' }),
    at: (t) => wrap(t, { before: ['ตอน', 'dtaawn'], glue: '' }),
    movie: (t) => wrap(t, { before: ['หนังเริ่ม', 'nǎng rə̂əm'], glue: '' }),
  },
  pl: {
    is: (t) => wrap(t, { before: 'Jest', glue: ' ' }),
    // sayPolishTime(…, 'at') has already put o before the time that takes it.
    at: (t) => t,
    movie: (t) => wrap(t, { before: 'Film zaczyna się', glue: ' ' }),
  },
  ru: {
    is: (t) => ({ text: `Сейчас ${t.text}`, roman: russianTranslit(`Сейчас ${t.text}`), ...(t.note ? { note: t.note } : {}) }),
    // половина седьмого is в половине седьмого, and one minute is accusative: в одну минуту второго.
    at: (t) => {
      const text = `в ${t.text.replace(/^половина /, 'половине ').replace(/(^|\s)одна минута/g, '$1одну минуту')}`;
      return { text, roman: russianTranslit(text), ...(t.note ? { note: t.note } : {}) };
    },
    movie: (t) => {
      const text = `Фильм начинается ${t.text}`;
      return { text, roman: russianTranslit(text), ...(t.note ? { note: t.note } : {}) };
    },
  },
};

/** The languages with sentences: the ones Telling the time says a time in. */
export const hasTimeSentences = (language: Language): boolean => !!FRAMES[language] && !!TIME_SAYERS[language];

/** A whole sentence in `language`: the usual way, and the other ways heard. `undefined` where the language has no time sayer. */
export function sayTimeSentence(language: Language, t: ClockTime, use: TimeUse): { everyday: Phrase; also: Phrase[] } | undefined {
  const frames = FRAMES[language];
  const sayer = TIME_SAYERS[language];
  if (!frames || !sayer) return undefined;
  // Polish changes the time itself after o; the others take the time as it is said alone.
  const saying = language === 'pl' ? sayPolishTime(t, use) : sayer(t);
  const build = (time: Phrase) => (use === 'is' ? frames.is(time) : frames.movie(frames.at(time)));
  const everyday = build(saying.everyday);
  return { everyday, also: distinct([everyday, ...saying.also.map(build)]).slice(1) };
}
