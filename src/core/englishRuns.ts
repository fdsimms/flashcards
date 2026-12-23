// Which parts of a card's text are English, for "English on Thai cards" (Settings, Font): in a language
// with a script of its own, the Latin letters are the English (and the romanization), so they can take a
// font of their own. Pure, so it's tested.

/** Latin letters, accented and IPA ones included. */
const LATIN = /[A-Za-z\u00AA\u00BA\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02AF\u1E00-\u1EFF]/;
/** Letters of the other scripts the languages are written in (Greek, Cyrillic, Thai, Japanese), with their punctuation. */
const OTHER = /[\u0370-\u052F\u0E00-\u0E7F\u1F00-\u1FFF\u3000-\u30FF\u3400-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/;

/** The same Latin letters, digits and punctuation as a CSS `unicode-range`, for a card page. */
export const LATIN_RANGE = 'U+0000-036F, U+1E00-1EFF, U+2000-206F, U+20A0-20CF';
/** Everything `LATIN_RANGE` leaves out. */
export const NOT_LATIN_RANGE = 'U+0370-1DFF, U+1F00-1FFF, U+2070-209F, U+20D0-10FFFF';

export interface Run {
  text: string;
  latin: boolean;
}

/**
 * `text` cut into Latin runs and the rest. A character that belongs to neither (a space, a digit,
 * punctuation, a stress mark) stays with the run before it, and one at the start with the run after it.
 * Text with no letters at all is not Latin.
 */
export function englishRuns(text: string): Run[] {
  const runs: Run[] = [];
  let waiting = '';
  for (const ch of text) {
    const latin = LATIN.test(ch) ? true : OTHER.test(ch) ? false : undefined;
    const last = runs[runs.length - 1];
    if (latin === undefined) {
      if (last) last.text += ch;
      else waiting += ch;
    } else if (last && last.latin === latin) last.text += ch;
    else {
      runs.push({ text: waiting + ch, latin });
      waiting = '';
    }
  }
  return runs.length || !waiting ? runs : [{ text: waiting, latin: false }];
}
