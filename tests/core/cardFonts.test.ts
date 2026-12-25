import { describe, expect, it } from 'vitest';
import { cardFontCss, pageFonts } from '../../src/core/cardFonts';
import { cardDocument } from '../../src/core/template';

const BASE = 'file:///docs/card-fonts-2/';

describe('cardFontCss', () => {
  it('declares each weight and sets the card body in it, with the system font as the fallback', () => {
    const css = cardFontCss({ id: 'nunito', base: BASE });
    expect(css).toContain('font-weight: 400; src: url("file:///docs/card-fonts-2/Nunito_400Regular.ttf")');
    expect(css).toContain('Nunito_600SemiBold.ttf');
    expect(css).toContain('Nunito_700Bold.ttf');
    expect(css).toContain('body.card { font-family: "Franki Nunito", -apple-system');
  });
  it('writes nothing for the system font', () => {
    expect(cardFontCss({ id: 'system', base: BASE })).toBe('');
  });
});

describe('cardFontCss with a font for the English', () => {
  const mitr = { id: 'mitr', base: BASE } as const;
  const inter = { id: 'inter', base: BASE } as const;
  const system = { id: 'system', base: BASE } as const;

  it('limits each family to its own letters, the English first', () => {
    const css = cardFontCss(mitr, inter);
    expect(css).toContain('Inter_400Regular.ttf"); unicode-range: U+0000-036F');
    expect(css).toContain('Mitr_400Regular.ttf"); unicode-range: U+0370-1DFF');
    expect(css).toContain('font-family: "Franki English Inter", "Franki Mitr", -apple-system');
    expect(pageFonts(css)).toEqual(['inter', 'mitr']);
  });
  it('sets only the English over a system card', () => {
    expect(cardFontCss(undefined, inter)).toContain('font-family: "Franki English Inter", -apple-system');
  });
  it('keeps the card font off the English when the English is the system font', () => {
    const css = cardFontCss(mitr, system);
    expect(css).toContain('unicode-range: U+0370-1DFF');
    expect(css).not.toContain('Franki English');
    expect(cardFontCss(undefined, system)).toBe('');
  });
  it('splits nothing when both are the same font', () => {
    expect(cardFontCss(inter, inter)).not.toContain('unicode-range');
  });
});

describe('pageFonts', () => {
  it('reads back the fonts a page was built with', () => {
    expect(pageFonts(`<style>${cardFontCss({ id: 'lora', base: BASE })}</style>`)).toEqual(['lora']);
    expect(pageFonts('<style>body {}</style>')).toEqual([]);
    expect(pageFonts('/*card-font:comicsans*/')).toEqual([]);
  });
});

describe('cardDocument with a font', () => {
  const opts = { css: '.card { font-family: arial; }', ord: 0, dark: false, autoplay: false };
  it('puts the font rule after the deck CSS, so it outranks the deck plain .card', () => {
    const html = cardDocument('<div>увидеть</div>', { ...opts, font: { id: 'inter', base: BASE } });
    expect(html.indexOf('.card { font-family: arial; }')).toBeLessThan(html.indexOf('body.card { font-family: "Franki Inter"'));
  });
  it('leaves the deck alone without a font or with the system font', () => {
    expect(cardDocument('<div>x</div>', opts)).not.toContain('card-font');
    expect(cardDocument('<div>x</div>', { ...opts, font: { id: 'system', base: BASE } })).not.toContain('card-font');
  });
});

describe('cardDocument at a text size', () => {
  const opts = { css: '.card { font-size: 18px; }', ord: 0, dark: false, autoplay: false };
  it('zooms the card content by the scale, after the deck CSS', () => {
    const html = cardDocument('<div>x</div>', { ...opts, scale: 1.2 });
    expect(html).toContain('#qa { zoom: 1.2; }');
    expect(html.indexOf('.card { font-size: 18px; }')).toBeLessThan(html.indexOf('#qa { zoom'));
  });
  it('adds nothing at the default size', () => {
    expect(cardDocument('<div>x</div>', { ...opts, scale: 1 })).not.toContain('zoom');
    expect(cardDocument('<div>x</div>', opts)).not.toContain('zoom');
  });
});

describe('cardDocument in Japanese', () => {
  const opts = { css: '', ord: 0, dark: false, autoplay: false };
  it("marks a side with kana as Japanese, with Japanese's face after the system font", () => {
    const html = cardDocument('<div>約束を破る</div>', opts);
    expect(html).toContain('<html lang="ja">');
    expect(html).toContain('font-family: -apple-system, system-ui, "Hiragino Sans", sans-serif;');
  });
  it('leaves kanji alone, which may be Chinese, and every other language', () => {
    for (const side of ['<div>学习</div>', '<div>увидеть</div>']) {
      const html = cardDocument(side, opts);
      expect(html).toContain('<html><head>');
      expect(html).not.toContain('Hiragino');
    }
  });
});
