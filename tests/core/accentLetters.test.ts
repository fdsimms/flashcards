import { describe, expect, it } from 'vitest';
import { barLetters, caretAfter, followTiles, markChoices, markTiles, nextMark, placeLetter } from '../../src/core/accentLetters';
import { checkAnswer } from '../../src/core/forms';
import { LANGUAGES, LANGUAGE_ORDER } from '../../src/reader/languages';

const at = (n: number) => ({ start: n, end: n });

describe('the letters on the bar', () => {
  it("leaves off ñ only while the Spanish keyboard, which has a key for it, is there", () => {
    expect(barLetters('es-MX', true)).toEqual(['á', 'é', 'í', 'ó', 'ú', 'ü']);
    expect(barLetters('es-MX', false)).toContain('ñ');
  });

  it("keeps German's umlauts, since a keyboard for two languages has no keys for them", () => {
    expect(barLetters('de-DE', true)).toEqual(['ä', 'ö', 'ü', 'ß']);
  });

  it('has none for a language typed on keys of its own, or for no language', () => {
    for (const tag of ['th-TH', 'ja-JP', 'en-US', undefined, null, '']) expect(barLetters(tag, true)).toEqual([]);
  });

  it('is one precomposed letter a key, none twice, for every language that has a bar', () => {
    const withBar = LANGUAGE_ORDER.filter((l) => barLetters(LANGUAGES[l].speech, false).length);
    expect(withBar.sort()).toEqual(['de', 'el', 'es', 'fr', 'nb', 'pl', 'ru']);
    for (const l of withBar) {
      const letters = barLetters(LANGUAGES[l].speech, false);
      expect(new Set(letters).size).toBe(letters.length);
      for (const letter of letters) expect([letter.length, letter]).toEqual([1, letter.normalize('NFC')]);
    }
  });
});

describe('tapping a letter', () => {
  it('goes in at the caret', () => {
    expect(placeLetter('ataj', at(4), 'é')).toEqual({ text: 'atajé', caret: 5 });
    expect(placeLetter('rbol', at(0), 'á')).toEqual({ text: 'árbol', caret: 1 });
    expect(placeLetter('ca', at(2), 'í')).toEqual({ text: 'caí', caret: 3 });
  });

  it('takes the place of the same letter typed without its mark', () => {
    expect(placeLetter('ataje', at(5), 'é')).toEqual({ text: 'atajé', caret: 5, over: 'e' });
    expect(placeLetter('lza', at(1), 'ł')).toEqual({ text: 'łza', caret: 1, over: 'l' });
    expect(placeLetter('arbol', at(1), 'á')).toEqual({ text: 'árbol', caret: 1, over: 'a' });
  });

  it('takes the place of the same letter with another mark', () => {
    expect(placeLetter('pré', at(3), 'è')).toEqual({ text: 'prè', caret: 3 });
    expect(placeLetter('ταϊ', at(3), 'ΐ').text).toBe('ταΐ');
    expect(placeLetter('ź', at(1), 'ż').text).toBe('ż');
  });

  it('puts the plain letter back when tapped again, for creé and ideę', () => {
    const first = placeLetter('cre', at(3), 'é');
    expect(first.text).toBe('cré');
    expect(placeLetter(first.text, at(first.caret), 'é', first.over)).toEqual({ text: 'creé', caret: 4 });
    const pl = placeLetter('ide', at(3), 'ę');
    expect(placeLetter(pl.text, at(pl.caret), 'ę', pl.over).text).toBe('ideę');
  });

  it('types the letter twice when the first was typed and not swapped in, for créé', () => {
    const first = placeLetter('cr', at(2), 'é');
    expect(first.over).toBeUndefined();
    expect(placeLetter(first.text, at(first.caret), 'é', first.over).text).toBe('créé');
  });

  it('keeps a capital a capital', () => {
    expect(placeLetter('E', at(1), 'é')).toEqual({ text: 'É', caret: 1, over: 'E' });
    expect(placeLetter('É', at(1), 'é', 'E').text).toBe('Eé');
  });

  it('takes the place of what is selected, whatever is before it', () => {
    expect(placeLetter('atajeste', { start: 4, end: 5 }, 'é')).toEqual({ text: 'atajéste', caret: 5 });
    expect(placeLetter('eaa', { start: 1, end: 3 }, 'é').text).toBe('eé');
  });

  it("never swaps a letter that isn't one letter with a mark", () => {
    expect(placeLetter('Stras', at(5), 'ß').text).toBe('Strasß');
    expect(placeLetter('co', at(2), 'œ').text).toBe('coœ');
  });

  it('takes a caret past the end of a text that got shorter as its end', () => {
    expect(placeLetter('a', at(9), 'é')).toEqual({ text: 'aé', caret: 2 });
  });
});

it("follows the caret iOS keeps from the end when the app changes the text", () => {
  expect(caretAfter('', 'hola', 0)).toBe(4);
  expect(caretAfter('hola', '', 4)).toBe(0);
  expect(caretAfter('ataje', 'atajé', 2)).toBe(2);
  expect(caretAfter('atajeste', 'a', 1)).toBe(0);
});

describe('changing the marks of an answer', () => {
  it('offers each letter its marks in the language, plain first', () => {
    expect(markChoices('o', 'es-MX')).toEqual(['o', 'ó']);
    expect(markChoices('ń', 'pl')).toEqual(['n', 'ń']);
    expect(markChoices('n', 'es')).toEqual(['n', 'ñ']);
    expect(markChoices('Z', 'pl-PL')).toEqual(['Z', 'Ź', 'Ż']);
    expect(markChoices('и', 'ru-RU')).toEqual(['и', 'й']);
    expect(markChoices('t', 'es-MX')).toEqual([]);
    expect(markChoices('o', undefined)).toEqual([]);
  });

  it("has no choices for ß and œ, which aren't one letter with a mark", () => {
    expect(markChoices('ß', 'de-DE')).toEqual([]);
    expect(markChoices('œ', 'fr-FR')).toEqual([]);
    expect(markChoices('o', 'fr-FR')).toEqual(['o', 'ô']);
  });

  it("keeps a mark the language doesn't use among them, so it can be taken off", () => {
    expect(markChoices('ò', 'es-MX')).toEqual(['o', 'ó', 'ò']);
  });

  it('marks every letter that could take one, not the wrong one', () => {
    expect(markTiles('atajo', 'es-MX').map((t) => (t.takesMark ? t.letter : '-')).join('')).toBe('a-a-o');
    expect(markTiles('ฉัน', 'th-TH').some((t) => t.takesMark)).toBe(false);
  });

  it('goes around a letter\'s marks', () => {
    expect(nextMark('atajo', 4, 'es-MX')).toBe('atajó');
    expect(nextMark('atajó', 4, 'es-MX')).toBe('atajo');
    expect(nextMark('zyc', 0, 'pl')).toBe('źyc');
    expect(nextMark('źyc', 0, 'pl')).toBe('życ');
    expect(nextMark('atajo', 1, 'es-MX')).toBe('atajo');
  });

  it('draws a held answer as its letters until it is typed in', () => {
    const shown = followTiles(undefined, 'zyc');
    expect(shown).toBe('zyc');
    expect(followTiles(shown, 'zyc')).toBe('zyc');
    expect(followTiles(shown, 'zy')).toBe(null);
    expect(followTiles(null, 'zyc')).toBe(null);
    expect(followTiles(null, undefined)).toBe(undefined);
  });

  it('can fix every answer the check calls almost right for a mark', () => {
    const slips: [string, string, string][] = [
      ['es', 'atajo', 'atajó'], ['fr', 'preferez', 'préférez'], ['pl', 'zyc', 'żyć'], ['de', 'fahrst', 'fährst'],
      ['nb', 'ol', 'øl'], ['el', 'εγραψα', 'έγραψα'], ['ru', 'мои', 'мой'],
    ];
    for (const [language, typed, answer] of slips) {
      expect(checkAnswer(typed, [answer])).toBe('almost');
      Array.from(answer).forEach((letter, i) => {
        if (typed[i] !== letter) expect([language, markChoices(typed[i], language)]).toEqual([language, expect.arrayContaining([letter])]);
      });
    }
  });
});
