import { describe, expect, it } from 'vitest';
import { APP_FONT_OPTIONS, fontFileNames, type AppFont } from '../../src/core/fonts';
import { placesAccent } from '../support/fontMarks';

const VOWELS = [...'аеиоуыэюяАЕИОУЫЭЮЯ'];

/**
 * Fonts whose license reserves their name, so a changed copy couldn't be called by it: as they come, with these vowels'
 * stress marks drawn beside the letter, or (Marck Script, with no accent of its own) the letter in the phone's font.
 */
const AS_THEY_COME: Partial<Record<AppFont, string>> = { comfortaa: 'яЮЯ', lora: 'юяЮЯ', marckScript: VOWELS.join('') };

// A card shows a Russian word with its stress marked. A vowel its font has no place on gets the mark beside it instead.
describe('the stress mark in the bundled fonts', () => {
  for (const font of APP_FONT_OPTIONS.filter((o) => !o.download && o.family && o.scripts.includes('cyrillic'))) {
    it(`${font.label} places it on every Russian vowel`, () => {
      for (const name of fontFileNames(font.id)) {
        const places = placesAccent(`assets/fonts/${name}`, 0x301, 'cyrl');
        // Replaced a font with a newer version? Run scripts/stress-accents.py on it.
        expect(VOWELS.filter((v) => !places(v)).join(''), name).toBe(AS_THEY_COME[font.id] ?? '');
      }
    });
  }
});
