import { describe, expect, it } from 'vitest';
import type { Language } from '../../src/reader/api';
import { LANGUAGE_ORDER } from '../../src/reader/languages';
import { guideWords } from '../../src/tools/guideWords';
import { IPA_GUIDES } from '../../src/tools/ipaGuide';
import { SOUND_GUIDES } from '../../src/tools/soundGuides';

describe('guideWords', () => {
  it('has every word both tabs play, each once', () => {
    for (const language of LANGUAGE_ORDER) {
      const words = guideWords(language);
      expect(new Set(words).size).toBe(words.length);
      for (const row of SOUND_GUIDES[language]?.rows ?? []) expect(words).toContain(row.example);
      for (const sound of IPA_GUIDES[language]?.sounds ?? []) expect(words).toContain(sound.example);
    }
  });

  it('starts with the Spelling tab, the one that opens first', () => {
    expect(guideWords('pl').slice(0, 2)).toEqual(['łyżka', 'woda']);
  });

  it('stays a short list, since opening a guide records all of it', () => {
    for (const language of LANGUAGE_ORDER as Language[]) expect(guideWords(language).length).toBeLessThan(80);
  });
});
