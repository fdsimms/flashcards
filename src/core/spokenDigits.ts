// The recognizer often writes a number as digits: "dieciséis" said comes back "16", which shares no letters with the
// word and reads as a different one. These are the ways such text reads in words, in the language it was heard in,
// for `bestHeard` (speaking.ts) to take when one of them is the answer. Pure, so it's tested.
import { frenchNumber } from '../tools/french/numbers';
import { germanCardinal, germanCardinalBeforeNoun } from '../tools/german/numbers';
import { greekCardinal, greekNumber } from '../tools/greek/numbers';
import { japaneseNumber } from '../tools/japanese/numbers';
import { norwegianCardinal } from '../tools/norwegian/numbers';
import { polishCardinal, polishNumber } from '../tools/polish/numbers';
import { russianCardinal } from '../tools/russian/numbers';
import { spanishCount, spanishNumber } from '../tools/spanish/numbers';
import { thaiNumber } from '../tools/thai/numbers';

/** Every way a language says a number: each gender or form a card might hold. */
const WAYS: Record<string, ((n: number) => string)[]> = {
  es: [(n) => spanishNumber(n), (n) => spanishNumber(n, true), spanishCount],
  fr: [(n) => frenchNumber(n), (n) => frenchNumber(n, true), (n) => frenchNumber(n, false, true)],
  de: [germanCardinal, germanCardinalBeforeNoun],
  el: [greekCardinal, (n) => greekNumber(n, 'feminine')],
  ja: [(n) => japaneseNumber(n)[0], (n) => japaneseNumber(n)[1]],
  nb: [norwegianCardinal, (n) => (n === 1 ? 'ett' : norwegianCardinal(n))],
  pl: [polishCardinal, (n) => polishNumber(n, true)],
  ru: [(n) => russianCardinal(n), (n) => russianCardinal(n, 'f')],
  th: [(n) => thaiNumber(n).map(([text]) => text).join('')],
};

/** The largest number every language's words reach. */
const MOST = 999_999;

/** A run of digits, with its thousands separated or not (16, 1.000, 1,000, 1 000). */
const DIGITS = /\d{1,3}(?:[.,\u00a0\u202f ]\d{3})+(?!\d)|\d+/g;

/** `heard` with its digits written out, each way the language of `speechTag` (es-MX) says them; none without digits. */
export function spelledOut(heard: string, speechTag: string | undefined): string[] {
  const lang = speechTag?.toLowerCase().split(/[-_]/)[0] ?? '';
  const ways = WAYS[lang === 'no' ? 'nb' : lang] ?? [];
  if (!/\d/.test(heard)) return [];
  return ways.flatMap((way) => {
    try {
      return [heard.replace(DIGITS, (run) => {
        const n = Number(run.replace(/\D/g, ''));
        return n <= MOST ? way(n) : run;
      })];
    } catch {
      // A form that stops short of this number (a feminine one only goes to 59 or 99).
      return [];
    }
  });
}
