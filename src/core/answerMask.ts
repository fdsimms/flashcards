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

/** A bracketed gloss, and what ends one gloss of a Meaning (a new line, "1.", a semicolon or a comma). */
const BRACKETED = /(\([^)]*\)|\[[^\]]*\])/;
const GLOSS_END = /(<br\s*\/?>|\n|[;,]|\b\d\.\s)/i;

/** A word English could spell the same way: one in the Latin alphabet. */
const LATIN = /^[\p{Script=Latin}\p{M}\s'’-]+$/u;

/**
 * A Meaning for a front: `maskWord` where the Meaning quotes the word, which is in brackets or as a gloss of
 * its own. Among other English words outside brackets it is English spelled like the answer, and stays:
 * "Mexican ___" asks for nothing (peso). A Meaning which is only the word is kept as written, with or
 * without a gloss in brackets after it ("euro (currency)"). A cognate (August for august, taxi for taksi,
 * euro for euro) is the whole question, and the front is blank without it.
 */
export function maskMeaning(meaning: string, word: string): string {
  const english = LATIN.test(word.trim());
  const masked = meaning
    .split(BRACKETED)
    .map((part, i) => {
      // Odd parts are the bracketed ones.
      if (i % 2) return maskWord(part, word);
      return part
        .split(GLOSS_END)
        .map((gloss) => {
          const out = maskWord(gloss, word);
          return english && !onlyMask(out) ? gloss : out;
        })
        .join('');
    })
    .join('');
  if (onlyMask(masked)) return meaning;
  const outside = meaning.replace(new RegExp(BRACKETED.source, 'g'), ' ');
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
