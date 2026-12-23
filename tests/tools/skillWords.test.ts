import { describe, expect, it } from 'vitest';
import type { Language } from '../../src/reader/api';
import { DRILL_STEPS, isOwnRound, drawQuestion, drillAnswer, hasDrills, type DrillQuestion, type DrillStep } from '../../src/tools/skills';
import { DIGIT_WORDS, groupWords, knownDays, knownMonths, MIN_MONTHS, MIN_ORDINALS, MONTH_MEANINGS, MONTH_WORDS, moreWords, mostOf, ORDINAL_DAY_WORDS, SKILL_WORD_NOTE_TYPE, stepNeeds, stillNeeded, WEEKDAY_MEANINGS, WEEKDAY_WORDS, WORD_SETS, wordDrafts } from '../../src/tools/skillWords';
import { weekdayOf } from '../../src/tools/date';
import { nichiWord } from '../../src/tools/japanese/numbers';
import { DATE_SAYERS } from '../../src/tools/tools';
import { SKILL_WORD_FIELDS } from '../../src/tools/skillWordFields';

const LANGUAGES = Object.keys(DATE_SAYERS) as Language[];

/** Everything a drill says for a question, lowercased, so a word can be looked for in it. */
function said(q: DrillQuestion, language: Language): string {
  const a = drillAnswer(q, language);
  if (!a) return '';
  return plain([a.everyday, ...a.also, ...(a.last ? [a.last.phrase] : [])].map((p) => `${p.text} ${p.roman ?? ''}`).join(' | '));
}

/** Lowercase, and without Greek's accents, which move when a word is inflected (ιανουάριος, ιανουαρίου). */
const plain = (s: string) => s.normalize('NFD').replace(/(?<=[\u0370-\u03ff][\u0300-\u036f]*)[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase();

/** A word's start: a drill says "marca" and "рублей" for "marzec" and "рубль", so only the first letters are compared. Enough to catch a wrong word. */
const stem = (w: string) => plain(w).slice(0, Math.min(3, Math.max(1, w.length - 1)));

const date = (month: number, day: number, year = 2026): DrillQuestion => ({ kind: 'date', date: { year, month, day }, parts: { weekday: true, year: false } });
const number = (n: number): DrillQuestion => ({ kind: 'number', question: { kind: 'number', n } });

describe('the word lists', () => {
  it('give twelve months, seven weekdays and ten numbers for every language that has date drills', () => {
    expect(LANGUAGES.length).toBeGreaterThan(0);
    for (const l of LANGUAGES) {
      for (const [list, size] of [[MONTH_WORDS, 12], [WEEKDAY_WORDS, 7], [DIGIT_WORDS, 10]] as const) {
        expect(list[l], l).toHaveLength(size);
        expect(new Set(list[l]).size, l).toBe(size);
      }
    }
    expect(MONTH_MEANINGS[1]).toBe('February');
    expect(WEEKDAY_MEANINGS[0]).toBe('Sunday');
  });

  it('are the words the drills say, in every language', () => {
    for (const l of LANGUAGES) {
      MONTH_WORDS[l]!.forEach((w, i) => expect(said(date(i + 1, 20), l), `${l} month ${i + 1}`).toContain(stem(w)));
      // The weekdays: find a date on each.
      for (let d = 0; d < 7; d++) {
        const day = Array.from({ length: 7 }, (_, k) => k + 1).find((k) => weekdayOf({ year: 2026, month: 3, day: k }) === d)!;
        expect(said(date(3, day), l), `${l} weekday ${d}`).toContain(stem(WEEKDAY_WORDS[l]![d]));
      }
      DIGIT_WORDS[l]!.forEach((w, i) => expect(said(number(i + 1), l), `${l} number ${i + 1}`).toContain(stem(w)));
      const words = groupWords('numbers', l);
      expect(said(number(100), l), `${l} hundred`).toContain(stem(words.find((w) => w.meaning === 'hundred')!.entry));
      expect(said(number(2000), l), `${l} thousand`).toContain(stem(words.find((w) => w.meaning === 'thousand')!.entry));
      const time = (hour: number, minute: number): DrillQuestion => ({ kind: 'time', time: { hour, minute } });
      const half = groupWords('time', l).find((w) => w.meaning === 'half');
      if (half) expect(said(time(3, 30), l), `${l} half`).toContain(stem(half.entry));
      // The word is written to the deck with its own part of speech: wpół is an adverb, not an adjective.
      if (half && l === 'pl') expect(half.pos).toBe('adverb');
      const quarter = groupWords('time', l).find((w) => w.meaning === 'quarter');
      if (quarter) expect(said(time(3, 15), l) + said(time(3, 45), l), `${l} quarter`).toContain(stem(quarter.entry));
      const currency = groupWords('money', l).find((w) => !w.pos);
      expect(currency, `${l} currency`).toBeDefined();
      expect(said({ kind: 'money', amount: 1500 }, l), `${l} currency`).toContain(stem(currency!.entry));
    }
  });
});

/** A word's first letters, accents off: the drills say it declined, so only its start is compared. */
const TEEN_NB = ['elleve', 'tolv', 'tretten', 'fjorten', 'femten', 'seksten', 'sytten', 'atten', 'nitten'];
const TENS_NB = ['tjue', 'tretti', 'førti', 'femti', 'seksti', 'sytti', 'åtti', 'nitti'];
/** A verb whose stem changes where its drills say it (empezar is said empieza). */
const STEM_CHANGES: Record<string, string> = { empezar: 'emp' };
const stem4 = (w: string) => STEM_CHANGES[w] ?? plain(w).slice(0, w.length <= 4 ? Math.max(1, w.length - 1) : Math.min(4, w.length - 2));

/** Every answer a step's drill gives in `language` over many seeded draws (time and money draw from a few thousand questions). */
function answersOf(step: DrillStep, language: Language): string {
  let state = 12345;
  const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
  const out = new Set<string>();
  // A small step draws the same question many times over: its answer is worked out once.
  const asked = new Set<string>();
  let previous: DrillQuestion | undefined;
  for (let i = 0; i < 4000; i++) {
    previous = drawQuestion(step, previous, random, language);
    const key = JSON.stringify(previous);
    if (asked.has(key)) continue;
    asked.add(key);
    out.add(said(previous, language));
  }
  return [...out].join(' | ');
}

describe('the words every drill step waits for', () => {
  const steps = DRILL_STEPS.flatMap((step) => (Object.keys(DATE_SAYERS) as Language[]).filter((l) => hasDrills(step.group, l)).map((l) => [step, l] as const))
    // A frames step, a grammar point's and a tense's wait for the learner's own words, which no drill says by name.
    .filter(([step]) => step.group !== 'frames' && step.group !== 'grammar' && !isOwnRound(step));

  it('are said in that step\'s answers, in every language (so no step waits for a word it never says)', { timeout: 60_000 }, () => {
    let checked = 0;
    for (const [step, language] of steps) {
      const answers = answersOf(step, language);
      // The number words are gated on every step that says a number, though a step says only some of them; the months and weekdays are checked above.
      for (const need of stepNeeds(step.id, language).filter((n) => !['number words', 'month names', 'weekday names'].includes(n.label))) {
        for (const word of need.words) {
          expect(answers, `${language} ${step.id}: ${need.label}, ${word}`).toContain(stem4(word));
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(600);
  });

  it('makes In a sentence wait for the words its sentences say beyond the time, in every language', () => {
    const labels = (l: Language) => stepNeeds('time-sentence', l).map((n) => n.label);
    for (const l of LANGUAGES) expect(labels(l), l).toContain('sentence words');
    expect(stepNeeds('time-sentence', 'nb').find((n) => n.label === 'sentence words')).toMatchObject({ words: ['klokke', 'film', 'begynne'], min: 3 });
    expect(stepNeeds('time-sentence', 'ru').find((n) => n.label === 'sentence words')?.words).toEqual(['в', 'сейчас', 'фильм', 'начинаться']);
    // The steps before it don't: a bare time says none of them.
    expect(stepNeeds('time-any', 'nb').map((n) => n.label)).not.toContain('sentence words');
  });

  it('only name steps that exist', () => {
    const ids = new Set(DRILL_STEPS.map((s) => s.id));
    for (const set of WORD_SETS) {
      for (const id of [...set.steps, ...Object.values(set.extraSteps ?? {}).flat()]) expect(ids.has(id), `${set.label}: ${id}`).toBe(true);
      for (const [l, words] of Object.entries(set.words)) expect(new Set(words!.map((w) => w.entry)).size, `${set.label} ${l}`).toBe(words!.length);
    }
  });

  it('leave no word of a language\'s drills unnamed: whatever the first answers of a group say is waited for or already a word of the language', () => {
    // Spot checks of words that were once missing: a day, a teen, a ten, a time word and a price word, each in the first step it is said.
    const first = (language: Language, step: string, word: string) =>
      expect(stepNeeds(step, language).some((n) => n.words.includes(word)), `${language} ${step} ${word}`).toBe(true);
    first('nb', 'dates-day', 'tiende');
    first('nb', 'numbers-99', 'tjue');
    first('de', 'time-quarters', 'nach');
    first('es', 'time-hours', 'la');
    first('fr', 'time-quarters', 'moins');
    first('el', 'time-quarters', 'παρά');
    first('th', 'time-hours', 'ตี');
    first('ja', 'dates-day', '日');
    first('pl', 'time-hours', 'trzeci');
    first('ru', 'time-hours', 'час');
  });
});

describe('the days a learner knows', () => {
  const dayLanguages = ['nb', 'de', 'pl', 'ru', 'es', 'fr', 'el', 'th', 'ja'] as const;
  const allWords = (l: Language) => WORD_SETS.flatMap((set) => set.words[l] ?? []).map((w) => w.entry);

  it('are none for a language whose days are not gated, and all of them once every word is known', () => {
    expect(knownDays('en', ['first'])).toEqual([]);
    for (const l of dayLanguages) expect(knownDays(l, allWords(l)), l).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
  });

  it('are exactly the days whose pieces are in the answer: every piece of every day is said', () => {
    for (const l of dayLanguages) {
      // A day is known when every word it is said with is; one word known at a time shows which pieces a day has.
      const daysOf = allWords(l).map((word) => ({ word, days: knownDays(l, [word]) }));
      for (let day = 1; day <= 31; day++) {
        const text = said(date(3, day), l);
        const pieces = daysOf.filter((w) => w.days.includes(day)).map((w) => w.word);
        for (const piece of pieces) expect(text, `${l} day ${day}: ${piece}`).toContain(stem4(piece));
      }
    }
  });

  it('are the days of the ordinals known, with the tens for the twenties', () => {
    const ordinals = ORDINAL_DAY_WORDS.nb!;
    expect(knownDays('nb', [])).toEqual([]);
    expect(knownDays('nb', ordinals.slice(0, 10))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(knownDays('nb', [...ordinals.slice(0, 10), 'tjue'])).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 21, 22, 23, 24, 25, 26, 27, 28, 29]);
    expect(knownDays('nb', ['første', 'tretti'])).toEqual([1, 31]);
    expect(knownDays('nb', ['tjuende', 'trettiende'])).toEqual([20, 30]);
    expect(knownDays('pl', ['pierwszy'])).toEqual([1]);
    expect(knownDays('es', ['primero', 'dos', 'veinte'])).toEqual([1, 2, 20]);
    expect(knownDays('ja', ['十日', '日', '十', '一', '三'])).toEqual([10, 11, 13, 30, 31]);
  });
});

describe('writing the words as notes', () => {
  it('writes each as a note of the deck\'s own type, tagged so Review brings some up', () => {
    const drafts = wordDrafts('nb', ['dates']);
    expect(drafts).toHaveLength(70);
    expect(drafts[1].fields).toMatchObject({ Entry: 'februar', Meaning: 'February', Language: 'norwegian', PartOfSpeech: 'noun', GenerateReverse: 'y', Register: 'neutral' });
    expect(drafts[1].fields.Context).toContain('<b>');
    expect(drafts[1].tags).toEqual(['skill::words']);
    expect(drafts[12].fields).toMatchObject({ Entry: 'søndag', Meaning: 'Sunday' });
    expect(SKILL_WORD_NOTE_TYPE).toBe('Omnilanguage');
    expect(wordDrafts('en', ['dates'])).toEqual([]);
  });

  it("writes a Japanese special day's reading, the one the drills say, so it isn't guessed from the kanji (二十日 is はつか)", () => {
    const days = wordDrafts('ja', ['dates']).filter((d) => d.fields.Meaning.endsWith('of the month'));
    expect(days).toHaveLength(13);
    for (const d of days) {
      const [written, reading] = nichiWord(Number(Object.entries({ 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十四: 14, 二十: 20, 二十四: 24 }).find(([k]) => `${k}日` === d.fields.Entry)![1]));
      expect(d.fields.Entry).toBe(written);
      expect(d.fields.KanaReading).toBe(reading);
    }
    expect(wordDrafts('nb', ['dates'])[0].fields).not.toHaveProperty('KanaReading');
  });

  it('writes a word two skills need once, with the part of speech it has', () => {
    const entries = wordDrafts('nb', ['numbers', 'money']).map((d) => d.fields.Entry);
    expect(entries.filter((e) => e === 'hundre')).toHaveLength(1);
    expect(entries).toEqual(expect.arrayContaining(['en', 'ti', 'hundre', 'tusen', 'krone']));
    expect(wordDrafts('nb', ['numbers'])[0].fields.PartOfSpeech).toBe('numeral');
    const time = wordDrafts('nb', ['time']).map((d) => [d.fields.Entry, d.fields.PartOfSpeech]);
    expect(time).toEqual(expect.arrayContaining([['halv', 'adjective'], ['kvart', 'noun'], ['tjue', 'numeral'], ['over', 'preposition'], ['på', 'preposition'], ['minutt', 'noun'], ['elleve', 'numeral']]));
    // Each word once however many steps say it: months, weekdays, one to ten, 21 ordinals, 9 teens, 8 tens, hundre, tusen and og.
    expect(new Set(wordDrafts('nb', ['dates']).map((d) => d.fields.Entry)).size).toBe(70);
  });

  it('writes every word with its example sentence, translation and register, which the house style requires', () => {
    for (const set of WORD_SETS) {
      for (const [language, words] of Object.entries(set.words) as [Language, readonly { entry: string }[]][]) {
        for (const { entry } of words) {
          const fields = SKILL_WORD_FIELDS[language]?.[entry];
          expect(fields, `${language} ${entry}`).toBeDefined();
          for (const name of ['Context', 'ContextTranslation', 'Register']) expect(fields![name], `${language} ${entry} ${name}`).toBeTruthy();
        }
      }
    }
  });

  it('has no fields for a word no skill says', () => {
    for (const [language, byEntry] of Object.entries(SKILL_WORD_FIELDS) as [Language, Record<string, unknown>][]) {
      const said = new Set(WORD_SETS.flatMap((set) => (set.words[language] ?? []).map((w) => w.entry)));
      for (const entry of Object.keys(byEntry)) expect(said.has(entry), `${language} ${entry}`).toBe(true);
    }
  });

  it('writes nothing for a group with no words in the language', () => {
    expect(groupWords('time', 'th').map((w) => w.entry)).toEqual(expect.arrayContaining(['ครึ่ง', 'โมง', 'นาที', 'ตี']));
    expect(wordDrafts('nb', ['consonants'])).toEqual([]);
  });
});

describe('what a drill step waits for', () => {
  it('is a few months for the first dates step, and all the weekdays as well after it', () => {
    expect(stepNeeds('dates-day', 'nb').map((n) => [n.label, n.min])).toEqual([['month names', MIN_MONTHS], ['number words', 8], ['day ordinals', MIN_ORDINALS]]);
    expect(stepNeeds('dates-day', 'en')).toEqual([]);
    expect(stepNeeds('dates-weekday', 'nb').map((n) => [n.label, n.min])).toEqual([['month names', MIN_MONTHS], ['weekday names', 7]]);
    expect(stepNeeds('dates-day', 'es').map((n) => n.label)).toEqual(['month names', 'number words', 'of', 'first']);
    expect(stepNeeds('dates-day', 'en')).toEqual([]);
  });

  it('is the number words, half, a quarter, the currency, a hundred and a thousand for the steps that say them', () => {
    const words = (step: string, l: Language) => stepNeeds(step, l).map((n) => n.words.join(' '));
    expect(stepNeeds('numbers-10', 'nb').map((n) => [n.label, n.min])).toEqual([['number words', 8]]);
    expect(words('numbers-999', 'th')).toEqual(['ร้อย']);
    expect(words('money-10000', 'pl')).toEqual(['tysiąc']);
    expect(words('money-1000', 'nb')).toEqual(['hundre', 'tusen', 'og']);
    expect(words('money-100', 'nb')).toEqual([DIGIT_WORDS.nb!.join(' '), 'hundre', 'krone', TEEN_NB.join(' '), TENS_NB.join(' ')]);
    expect(words('time-hours', 'nb')).toEqual([DIGIT_WORDS.nb!.join(' '), 'halv', 'elleve tolv']);
    expect(words('time-quarters', 'pl')).toEqual(['kwadrans', 'po', 'za']);
    expect(words('time-hours', 'pl')).toContain('wpół');
    expect(words('time-hours', 'th')).toEqual(expect.arrayContaining(['ครึ่ง', 'โมง']));
    expect(words('time-quarters', 'th')).toEqual(['นาที']);
    expect(words('time-five', 'nb')).toEqual(['tjue']);
    expect(words('time-five', 'pl')).toEqual(['dwadzieścia']);
    expect(stepNeeds('numbers-99', 'nb').map((n) => n.label)).toEqual(['numbers 11 to 19', 'tens']);
    expect(stepNeeds('numbers-99', 'pl').map((n) => n.label)).toEqual(['numbers 11 to 19', 'tens']);
    // A year says hundred and thousand in Thai and French, thousand but not hundred in Spanish.
    expect(words('dates-year', 'th')).toEqual(expect.arrayContaining(['ร้อย', 'พัน']));
    expect(words('dates-year', 'es')).toEqual(expect.arrayContaining(['mil', 'novecientos']));
    expect(words('dates-year', 'es')).not.toContain('cien');
  });

  it('counts a month known by the known headwords', () => {
    expect(knownMonths('nb', ['januar', 'mai', 'bil'])).toEqual([1, 5]);
    expect(knownMonths('en', ['january'])).toEqual([]);
  });

  it('says what is still missing, or nothing once there is enough', () => {
    const [months, weekdays] = stepNeeds('dates-weekday', 'nb');
    const known = (settled: string[], started = settled) => ({ settled, started });
    expect(stillNeeded(months, known(['januar']))).toBe('2 more month names');
    expect(stillNeeded(months, known(['januar', 'mars']))).toBe('1 more month name');
    expect(stillNeeded(months, known(['januar', 'februar', 'mars']))).toBeUndefined();
    expect(stillNeeded(weekdays, known(['mandag']))).toBe('weekday names');
    expect(stillNeeded(weekdays, known(WEEKDAY_WORDS.nb!.slice()))).toBeUndefined();
    const [hundred] = stepNeeds('numbers-999', 'nb');
    expect(stillNeeded(hundred, known(['hund']))).toBe('hundre');
  });

  it('needs most of a set of numbers settled, and the rest started, so a drill never asks for one never seen', () => {
    const known = (settled: string[], started = settled) => ({ settled, started });
    const [digits] = stepNeeds('numbers-10', 'pl');
    const words = DIGIT_WORDS.pl!.slice();
    expect(digits.min).toBe(8);
    expect(stillNeeded(digits, known(words.slice(0, 8), words))).toBeUndefined();
    expect(stillNeeded(digits, known(words.slice(0, 7), words))).toBe('1 more of the number words');
    expect(stillNeeded(digits, known(words.slice(0, 8), words.slice(0, 9)))).toBe('1 more of the number words');
    expect([10, 9, 8, 6, 4].map(mostOf)).toEqual([8, 8, 7, 5, 4]);
    // The days of the week in order are asked from the whole week.
    expect(stepNeeds('order-weekdays', 'pl')[0].min).toBe(7);
    expect(stepNeeds('order-weekdays', 'pl')[0].allStarted).toBeUndefined();
  });
});

describe('moreWords', () => {
  it('says one word as one', () => {
    expect(moreWords(3, 'month names')).toBe('3 more month names');
    expect(moreWords(1, 'month names')).toBe('1 more month name');
    expect(moreWords(1, 'words for a wish (health, luck, success)')).toBe('1 more word for a wish (health, luck, success)');
  });
});
