import { describe, expect, it } from 'vitest';
import {
  APP_FONT_OPTIONS, CYCLE_FONTS, coverageLine, fontCovers, fontOption, fontsCovering, missingScripts, DEFAULT_FONT_SETTINGS, cardFontFor, deckFontMode, poolForMode, fontFileName, fontFileNames, launchFont, normalizeFontWeight,
  parseFontSettings, englishChoice, withEnglishFont, resolveFontFace, togglePoolFont, languageCode, languageScripts, languageChoice, withLanguageFont, type AppFont,
} from '../../src/core/fonts';
import { deckCardFonts } from '../../src/core/deckTree';

describe('normalizeFontWeight', () => {
  it('snaps any weight onto the three bundled faces', () => {
    expect(normalizeFontWeight(undefined)).toBe(400);
    expect(normalizeFontWeight('normal')).toBe(400);
    expect(normalizeFontWeight('500')).toBe(400);
    expect(normalizeFontWeight('600')).toBe(600);
    expect(normalizeFontWeight('bold')).toBe(700);
    expect(normalizeFontWeight('800')).toBe(700);
    expect(normalizeFontWeight('junk')).toBe(400);
  });
});

describe('resolveFontFace', () => {
  it('names the PostScript face, or nothing for the system font', () => {
    expect(resolveFontFace('nunito', '600')).toBe('Nunito-SemiBold');
    expect(resolveFontFace('sourceSerif', undefined)).toBe('SourceSerif4-Regular');
    expect(resolveFontFace('system', '700')).toBeUndefined();
  });
  it('has a file for every face', () => {
    expect(fontFileName('lora', 700)).toBe('Lora_700Bold.ttf');
    expect(fontFileNames('inter')).toEqual(['Inter_400Regular.ttf', 'Inter_600SemiBold.ttf', 'Inter_700Bold.ttf']);
    expect(fontFileNames('system')).toEqual([]);
  });
});

describe('parseFontSettings', () => {
  it('falls back to the default for nothing, junk or an unshipped font', () => {
    expect(parseFontSettings(undefined)).toEqual(DEFAULT_FONT_SETTINGS);
    expect(parseFontSettings('{nope')).toEqual(DEFAULT_FONT_SETTINGS);
    expect(parseFontSettings('{"font":"outfit"}').font).toBe('rubik');
  });
  it('is Rubik until a font is chosen, and keeps the system font once that is the choice', () => {
    expect(DEFAULT_FONT_SETTINGS.font).toBe('rubik');
    expect(parseFontSettings('{"font":"system"}').font).toBe('system');
  });
  it('keeps a valid choice, drops unknown pool entries, and never leaves the pool empty', () => {
    const s = parseFontSettings(JSON.stringify({ font: 'lora', random: true, pool: ['inter', 'outfit', 'inter'], onCards: false }));
    expect(s).toEqual({ font: 'lora', random: true, pool: ['inter'], onCards: false, languages: {}, english: {} });
    expect(parseFontSettings('{"font":"lora","pool":[]}').pool).toEqual(['lora']);
  });
});

describe('language fonts', () => {
  it('reads a font per language back, dropping unknown fonts and bad codes', () => {
    const s = parseFontSettings(JSON.stringify({ languages: { ru: 'lora', th: 'outfit', 'x y': 'inter', pl: 'system' } }));
    expect(s.languages).toEqual({ ru: 'lora', pl: 'system' });
    expect(parseFontSettings(JSON.stringify({ languages: 'ru' })).languages).toEqual({});
  });
  it('turns a speech tag into the code the settings are keyed by', () => {
    expect(languageCode('ru-RU')).toBe('ru');
    expect(languageCode('nb-NO')).toBe('nb');
    expect(languageCode('no')).toBe('nb');
    expect(languageCode('TH')).toBe('th');
    expect(languageCode(undefined)).toBeUndefined();
    expect(languageCode('')).toBeUndefined();
  });
  it('knows the scripts a language needs', () => {
    expect(languageScripts('ru-RU')).toEqual(['cyrillic']);
    expect(languageScripts('el')).toEqual(['greek']);
    expect(languageScripts('de-DE')).toEqual([]);
  });
  it('finds a language\'s choice by tag, and sets and clears one', () => {
    const s = withLanguageFont(DEFAULT_FONT_SETTINGS, 'ru-RU', 'lora');
    expect(languageChoice(s, 'ru')).toBe('lora');
    expect(languageChoice(s, 'ru-RU')).toBe('lora');
    expect(languageChoice(s, 'pl')).toBeUndefined();
    expect(withLanguageFont(s, 'th', 'system').languages).toEqual({ ru: 'lora', th: 'system' });
    expect(withLanguageFont(s, 'ru', undefined).languages).toEqual({});
    expect(withLanguageFont(s, '', 'inter')).toBe(s);
  });
});

describe('launchFont', () => {
  const s = { ...DEFAULT_FONT_SETTINGS, font: 'lora' as AppFont, pool: ['nunito', 'inter', 'manrope'] as AppFont[] };
  it('uses the chosen font unless random is on', () => {
    expect(launchFont(s, () => 0.9)).toBe('lora');
  });
  it('picks from the pool when random is on, including at the edges of the draw', () => {
    expect(launchFont({ ...s, random: true }, () => 0)).toBe('nunito');
    expect(launchFont({ ...s, random: true }, () => 0.5)).toBe('inter');
    expect(launchFont({ ...s, random: true }, () => 0.999999)).toBe('manrope');
    expect(launchFont({ ...s, random: true }, () => 1)).toBe('manrope');
  });
});

describe('togglePoolFont', () => {
  it('adds in list order, removes, and keeps the last one', () => {
    expect(togglePoolFont(['lora'], 'nunito')).toEqual(['nunito', 'lora']);
    expect(togglePoolFont(['nunito', 'lora'], 'nunito')).toEqual(['lora']);
    expect(togglePoolFont(['lora'], 'lora')).toEqual(['lora']);
  });
});

describe('deckFontMode and poolForMode', () => {
  it('reads one font as a fixed font and several as randomized', () => {
    expect(deckFontMode([])).toBe('app');
    expect(deckFontMode(['inter'])).toBe('deck');
    expect(deckFontMode(['inter', 'lora'])).toBe('random');
  });
  it('keeps the first font when going to a deck font, and the chosen fonts when randomizing', () => {
    expect(poolForMode('deck', ['inter', 'lora'], ['manrope'])).toEqual(['inter']);
    expect(poolForMode('random', ['inter'], ['manrope', 'inter'])).toEqual(['inter']);
    expect(poolForMode('random', ['inter', 'lora'], ['manrope'])).toEqual(['inter', 'lora']);
  });
  it('starts from the fonts that can draw the deck when none was chosen', () => {
    expect(poolForMode('deck', [], ['manrope', 'inter'])).toEqual(['manrope']);
    expect(poolForMode('random', [], ['manrope', 'inter'])).toEqual(['manrope', 'inter']);
    expect(poolForMode('deck', [], [])).toEqual([]);
  });
  it('clears the list for the app font', () => {
    expect(poolForMode('app', ['inter'], ['inter'])).toEqual([]);
  });
});

describe('cardFontFor', () => {
  it('gives no font for a deck that does not cycle', () => {
    expect(cardFontFor([], 'c1', 1)).toBeUndefined();
  });
  it('is the same for one card in one session, and always from the pool', () => {
    const pool: AppFont[] = ['nunito', 'lora', 'inter'];
    expect(cardFontFor(pool, 'c1', 7)).toBe(cardFontFor(pool, 'c1', 7));
    for (let i = 0; i < 50; i++) expect(pool).toContain(cardFontFor(pool, `card${i}`, 3));
  });
  it('spreads cards over the pool and reshuffles with the session', () => {
    const pool = CYCLE_FONTS;
    const ids = Array.from({ length: 200 }, (_, i) => `card${i}`);
    const a = ids.map((id) => cardFontFor(pool, id, 1));
    const b = ids.map((id) => cardFontFor(pool, id, 2));
    expect(new Set(a).size).toBe(pool.length);
    expect(a.filter((f, i) => f !== b[i]).length).toBeGreaterThan(100);
  });
});

describe('the font list', () => {
  it('has the system font first and every other one bundled', () => {
    expect(APP_FONT_OPTIONS[0].id).toBe('system');
    expect(CYCLE_FONTS).not.toContain('system');
    for (const id of CYCLE_FONTS) expect(fontFileNames(id)).toHaveLength(fontOption(id).weights.length);
  });
});

describe('deckCardFonts', () => {
  const all = (entries: Record<string, AppFont[]>) => new Map(Object.entries(entries).map(([d, cardFonts]) => [d, { cardFonts }]));
  it('is empty when nothing is set, so cards use the app font', () => {
    expect(deckCardFonts('Русский', new Map())).toEqual([]);
  });
  it('is inherited from the nearest deck above, and an empty list on a subdeck turns it off', () => {
    const s = all({ 'Русский': ['lora', 'inter'], 'Русский::Глаголы': [] });
    expect(deckCardFonts('Русский::Слова', s)).toEqual(['lora', 'inter']);
    expect(deckCardFonts('Русский::Глаголы', s)).toEqual([]);
  });
  it('drops a font that is no longer shipped', () => {
    expect(deckCardFonts('A', all({ A: ['outfit' as AppFont, 'lora'] }))).toEqual(['lora']);
  });
});

describe('a family with fewer faces', () => {
  it('draws every weight in its only face', () => {
    expect(resolveFontFace('yomogi', '700')).toBe('Yomogi-Regular');
    expect(resolveFontFace('yomogi', '600')).toBe('Yomogi-Regular');
    expect(fontFileNames('yomogi')).toEqual(['Yomogi_400Regular.ttf']);
  });
  it('takes the nearest face, the heavier when two are as near', () => {
    expect(resolveFontFace('charmonman', '400')).toBe('Charmonman-Regular');
    expect(resolveFontFace('charmonman', '600')).toBe('Charmonman-Bold');
    expect(resolveFontFace('charmonman', '700')).toBe('Charmonman-Bold');
  });
});

describe('script coverage', () => {
  it('knows what each font covers', () => {
    expect(fontCovers('nunito', ['cyrillic'])).toBe(true);
    expect(fontCovers('nunito', ['greek'])).toBe(false);
    expect(fontCovers('comfortaa', ['cyrillic', 'greek'])).toBe(true);
    expect(fontCovers('mali', ['thai'])).toBe(true);
    expect(fontCovers('mali', ['cyrillic'])).toBe(false);
    expect(fontCovers('system', ['thai', 'japanese', 'greek'])).toBe(true);
    expect(missingScripts('lora', ['cyrillic', 'greek'])).toEqual(['greek']);
  });
  it('lists the fonts for a deck, and none when nothing covers it', () => {
    expect(fontsCovering([])).toEqual(CYCLE_FONTS);
    expect(fontsCovering(['greek'])).toEqual(['inter', 'manrope', 'comfortaa', 'sourceSerif', 'alegreya', 'zenKurenaido', 'zenMaru']);
    expect(fontsCovering(['thai']).sort()).toEqual(['charmonman', 'mali', 'mitr', 'prompt', 'sriracha']);
    expect(fontsCovering(['thai', 'japanese'])).toEqual([]);
  });
  it('describes coverage for a row', () => {
    expect(coverageLine('inter')).toBe('Latin, Cyrillic, Greek');
    expect(coverageLine('system')).toBe('Every script');
    expect(fontOption('zenMaru').scripts).toContain('japanese');
  });
});

describe('the English font on a language\'s cards', () => {
  it('reads back only languages with a script of their own, and only real fonts', () => {
    const s = parseFontSettings(JSON.stringify({ english: { th: 'nunito', pl: 'inter', ru: 'outfit', el: 'system' } }));
    expect(s.english).toEqual({ th: 'nunito', el: 'system' });
  });
  it('is chosen and cleared by language', () => {
    const s = withEnglishFont(DEFAULT_FONT_SETTINGS, 'th-TH', 'nunito');
    expect(englishChoice(s, 'th')).toBe('nunito');
    expect(englishChoice(withEnglishFont(s, 'th', undefined), 'th')).toBeUndefined();
    expect(withEnglishFont(s, 'pl', 'inter')).toBe(s);
  });
});
