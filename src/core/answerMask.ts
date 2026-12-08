/**
 * Keeps a front from giving away its answer. A reverse card shows the Meaning and asks for the word,
 * but a Meaning often quotes the word ("to sign up (melde seg på)", "neither (paired: weder…noch)"),
 * and a "Not: …" hint can name a word spelled almost the same as the answer (заболеть for заболевать).
 */

/** Scripts written without spaces between words, where a word is found inside a longer run. */
const UNSPACED = /[฀-๿぀-ヿ㐀-鿿]/;

/** What replaces the answer where a front quotes it. */
export const MASK = '___';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The text with each whole-word occurrence of `word` replaced by `MASK` (case-insensitive, accents
 * as written). Text is returned as it was when the word isn't in it or is empty.
 */
export function maskWord(text: string, word: string): string {
  const w = word.trim();
  if (!w) return text;
  const edge = UNSPACED.test(w) ? '' : '(?<![\\p{L}\\p{M}\\p{N}])';
  const edgeEnd = UNSPACED.test(w) ? '' : '(?![\\p{L}\\p{M}\\p{N}])';
  return text.replace(new RegExp(`${edge}${escape(w)}${edgeEnd}`, 'giu'), MASK);
}

/** Whether nothing but the mask, punctuation and spaces is left. */
const onlyMask = (text: string) => !text.replace(new RegExp(escape(MASK), 'g'), '').replace(/[\p{P}\p{S}\s]+/gu, '');

/**
 * A Meaning for a front: `maskWord`, except that a Meaning which is the word itself is kept as written,
 * with or without a gloss in brackets after it ("euro (currency)"). A cognate (August for august, taxi for
 * taksi, euro for euro) is the whole question, and the front is blank without it.
 */
export function maskMeaning(meaning: string, word: string): string {
  const masked = maskWord(meaning, word);
  if (onlyMask(masked)) return meaning;
  const outside = meaning.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
  const maskedOutside = maskWord(outside, word);
  return maskedOutside !== outside && onlyMask(maskedOutside) ? meaning : masked;
}

/**
 * Whether two words share enough of their start to hand over the answer: a common beginning of at
 * least four letters that is at least two fifths of the shorter word (заболеть and заболевать share
 * заболе, six of eight letters; удивиться and удивляться share only удив, four of nine, which is
 * still the same verb in its other aspect; esperar and aguardar share nothing).
 */
export function sharesStem(a: string, b: string): boolean {
  const x = [...a.normalize('NFC').toLocaleLowerCase()];
  const y = [...b.normalize('NFC').toLocaleLowerCase()];
  let n = 0;
  while (n < x.length && n < y.length && x[n] === y[n]) n++;
  return n >= Math.min(4, Math.min(x.length, y.length)) && n * 5 >= Math.min(x.length, y.length) * 2;
}
