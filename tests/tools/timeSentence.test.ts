import { describe, expect, it } from 'vitest';
import { LANGUAGE_ORDER } from '../../src/reader/languages';
import { hasTimeSentences, sayTimeSentence, TIME_SENTENCE_ENGLISH, type TimeUse } from '../../src/tools/timeSentence';
import { TIME_SAYERS } from '../../src/tools/tools';
import type { ClockTime } from '../../src/tools/time';

const say = (language: Parameters<typeof sayTimeSentence>[0], hour: number, minute: number, use: TimeUse) => sayTimeSentence(language, { hour, minute }, use)!;
const text = (language: Parameters<typeof sayTimeSentence>[0], hour: number, minute: number, use: TimeUse) => say(language, hour, minute, use).everyday.text;

describe('a time in a sentence', () => {
  it('has sentences in every language Telling the time says a time in, and no other', () => {
    for (const language of LANGUAGE_ORDER) expect(hasTimeSentences(language)).toBe(!!TIME_SAYERS[language]);
    expect(sayTimeSentence('en', { hour: 6, minute: 0 }, 'is')).toBeUndefined();
  });

  it('asks the English with the clock\'s digits', () => {
    expect(TIME_SENTENCE_ENGLISH.is('06:00')).toBe("It's 06:00.");
    expect(TIME_SENTENCE_ENGLISH.at('18:45')).toBe('The movie starts at 18:45.');
  });

  it('says it is six o\'clock, and the movie at six, in each language', () => {
    expect(text('nb', 6, 0, 'is')).toBe('Klokka er seks');
    expect(text('nb', 6, 0, 'at')).toBe('Filmen begynner klokka seks');
    expect(text('de', 6, 0, 'is')).toBe('Es ist sechs Uhr');
    expect(text('de', 6, 0, 'at')).toBe('Der Film beginnt um sechs Uhr');
    expect(text('fr', 6, 0, 'is')).toBe('Il est six heures');
    expect(text('fr', 6, 0, 'at')).toBe('Le film commence à six heures');
    expect(text('es', 6, 0, 'is')).toBe('Son las seis');
    expect(text('es', 6, 0, 'at')).toBe('La película empieza a las seis');
    expect(text('el', 6, 0, 'is')).toBe('Είναι έξι');
    expect(text('el', 6, 0, 'at')).toBe('Η ταινία αρχίζει στις έξι');
    expect(text('ja', 6, 0, 'is')).toBe('六時です');
    expect(text('ja', 6, 0, 'at')).toBe('映画は六時に始まります');
    expect(text('th', 6, 0, 'is')).toBe('ตอนนี้หกโมงเช้า');
    expect(text('th', 6, 0, 'at')).toBe('หนังเริ่มตอนหกโมงเช้า');
    expect(text('pl', 6, 0, 'is')).toBe('Jest szósta');
    expect(text('pl', 6, 0, 'at')).toBe('Film zaczyna się o szóstej');
    expect(text('ru', 6, 0, 'is')).toBe('Сейчас шесть часов');
    expect(text('ru', 6, 0, 'at')).toBe('Фильм начинается в шесть часов');
  });

  it('keeps the readings of a language not written in Latin letters', () => {
    expect(say('ja', 6, 0, 'at').everyday.roman).toBe('えいがは ろくじ に はじまります');
    expect(say('th', 6, 0, 'is').everyday.roman).toBe('dtaawn-níi hòk moong cháao');
    expect(say('el', 6, 0, 'is').everyday.roman).toBe('íne éxi');
    expect(say('ru', 6, 0, 'is').everyday.roman).toBe('Seychas shest\' chasov');
    expect(say('de', 6, 0, 'is').everyday.roman).toBeUndefined();
  });

  it('gives the other ways heard, in the sentence too', () => {
    expect(say('nb', 6, 0, 'is').also.map((p) => p.text)).toEqual(['Klokka er seks om morgenen']);
    expect(say('es', 13, 0, 'at').also.map((p) => p.text)).toContain('La película empieza a la una de la tarde');
    expect(say('ja', 6, 0, 'is').also.map((p) => p.text)).toContain('午前六時です');
  });

  it('puts the verb and the article where the language does', () => {
    // Spanish: es la una, but son las dos; noon and midnight are singular.
    expect(text('es', 13, 10, 'is')).toBe('Es la una y diez');
    expect(text('es', 13, 10, 'at')).toBe('La película empieza a la una y diez');
    expect(text('es', 6, 50, 'is')).toBe('Son diez para las siete');
    // Greek: στη before μία, στις before the rest.
    expect(text('el', 13, 10, 'at')).toBe('Η ταινία αρχίζει στη μία και δέκα');
    expect(text('el', 15, 10, 'at')).toBe('Η ταινία αρχίζει στις τρεις και δέκα');
    // Norwegian: midnight has no klokka before it.
    expect(say('nb', 0, 0, 'at').also.map((p) => p.text)).toContain('Filmen begynner ved midnatt');
  });

  it('puts the time in the case the language needs after "at"', () => {
    // Polish: the hour in the locative after o, a time counted with za takes no o.
    expect(text('pl', 7, 30, 'at')).toBe('Film zaczyna się o wpół do ósmej');
    expect(text('pl', 6, 50, 'at')).toBe('Film zaczyna się za dziesięć siódma');
    expect(text('pl', 6, 50, 'is')).toBe('Jest za dziesięć siódma');
    expect(text('pl', 14, 15, 'at')).toBe('Film zaczyna się o kwadrans po drugiej');
    expect(text('pl', 1, 1, 'at')).toBe('Film zaczyna się o minutę po pierwszej');
    expect(text('pl', 3, 32, 'at')).toBe('Film zaczyna się o trzeciej trzydzieści dwie');
    // The 24-hour reading isn't offered after o.
    expect(say('pl', 13, 0, 'at').also.map((p) => p.text).some((x) => x.includes('trzynasta'))).toBe(false);
    // Russian: половина takes в половине, and one minute is accusative.
    expect(text('ru', 7, 30, 'at')).toBe('Фильм начинается в половине восьмого');
    expect(text('ru', 7, 30, 'is')).toBe('Сейчас половина восьмого');
    expect(text('ru', 1, 1, 'at')).toBe('Фильм начинается в одну минуту второго');
    expect(text('ru', 1, 21, 'at')).toBe('Фильм начинается в двадцать одну минуту второго');
    expect(text('ru', 6, 50, 'at')).toBe('Фильм начинается в без десяти семь');
  });

  it('writes a sentence for every language at every minute of the day', () => {
    // Listed and expected once: an expect for each of the 130,000 checks took longer than the sentences.
    const wrong: string[] = [];
    let checked = 0;
    for (const language of LANGUAGE_ORDER.filter(hasTimeSentences)) {
      for (let h = 0; h < 24; h++) {
        for (let m = 0; m < 60; m++) {
          const t: ClockTime = { hour: h, minute: m };
          const alone = TIME_SAYERS[language]!(t).everyday;
          for (const use of ['is', 'at'] as const) {
            const { everyday, also } = sayTimeSentence(language, t, use)!;
            const check = (ok: boolean, what: string) => { if (!ok) wrong.push(`${language} ${use} ${h}:${m} ${what}: ${everyday.text}`); };
            // The time as the language says it alone is in the sentence, except Polish and Russian, which change its case after "at".
            if (!(use === 'at' && (language === 'pl' || language === 'ru'))) check(everyday.text.includes(alone.text), 'lacks the time');
            check(everyday.text.length > alone.text.length, 'is no longer than the time');
            // The usual way is never repeated among the others, and none is empty.
            check(!also.some((p) => p.text === everyday.text), 'is repeated among the others');
            check(also.every((p) => p.text.length > 0), 'has an empty one among the others');
            // A reading goes with a sentence whenever the time has one.
            check((everyday.roman === undefined) === (alone.roman === undefined), 'has a reading where the time has none, or lacks one');
            checked++;
          }
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(checked).toBe(LANGUAGE_ORDER.filter(hasTimeSentences).length * 2 * 24 * 60);
  });
});
