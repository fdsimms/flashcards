/**
 * The theme's text colors have to be readable on what they sit on, in both modes (WCAG AA: 4.5:1
 * for text, 3:1 for icons and the quiet tier). A new color or a nudge to an old one that drops
 * below fails here, instead of being found by someone squinting at a phone in sunlight.
 *
 * theme.ts imports react-native, which vitest's node environment can't load, so the tokens are
 * read from its source, as tests/noRawColors.test.ts reads the screens.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(join(__dirname, '..', 'src', 'ui', 'theme.ts'), 'utf8');

function tokens(name: string): Record<string, string> {
  const block = new RegExp(`const ${name}[^=]*= \\{([\\s\\S]*?)\\n\\};`).exec(source)?.[1] ?? '';
  return Object.fromEntries([...block.matchAll(/(\w+): '(#[0-9a-fA-F]{6}|rgba\([^)]*\))'/g)].map((m) => [m[1], m[2]]));
}

/** A translucent fill as it looks over `under`. */
function over(color: string, under: string): string {
  const m = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(color);
  if (!m) return color;
  const alpha = Number(m[4]);
  return `#${[1, 2, 3].map((i) => Math.round(Number(m[i]) * alpha + parseInt(under.slice(i * 2 - 1, i * 2 + 1), 16) * (1 - alpha)).toString(16).padStart(2, '0')).join('')}`;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe.each(['light', 'dark'] as const)('theme contrast, %s', (mode) => {
  const t = tokens(mode);

  it('shows a button on the paper inside a box filled with `fill`', () => {
    const paper = tokens(mode === 'light' ? 'paperLight' : 'paperDark');
    const button = over(paper.controlWash, paper.fill);
    // The bug was an opaque button the very color of the box. 1.08 is about what a box is against the paper.
    expect(contrast(button, paper.fill)).toBeGreaterThanOrEqual(1.08);
    expect(contrast(paper.text, button)).toBeGreaterThanOrEqual(4.5);
  });

  it("shows the word being said on Watch's shaded line, and reads it", () => {
    const paper = tokens(mode === 'light' ? 'paperLight' : 'paperDark');
    const line = over(paper.accentFill, paper.bg);
    const word = over(paper.spokenOnLine, line);
    // `spoken`, made for a line with no shade, was 1.15 and 1.21 on it, and hardly showed.
    expect(contrast(word, line)).toBeGreaterThanOrEqual(1.35);
    expect(contrast(paper.text, word)).toBeGreaterThanOrEqual(4.5);
  });

  it('reads the tokens it checks', () => {
    for (const name of ['bg', 'surface', 'text', 'textTertiary', 'accent', 'onAccent', 'again', 'hard', 'onHard']) {
      expect(t[name], name).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it.each(['text', 'textSecondary', 'accent', 'danger', 'warning', 'countNew', 'countLearn', 'countDue'])('%s reads on the background and on a surface', (name) => {
    expect(contrast(t[name], t.bg), `${name} on bg`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t[name], t.surface), `${name} on surface`).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the quiet tier at 3:1, for icons and dimmed numbers', () => {
    expect(contrast(t.textTertiary, t.bg)).toBeGreaterThanOrEqual(3);
    expect(contrast(t.textTertiary, t.surface)).toBeGreaterThanOrEqual(3);
  });

  it('keeps the quiet tier below the readable one, so the two still differ', () => {
    expect(contrast(t.textTertiary, t.bg)).toBeLessThan(contrast(t.textSecondary, t.bg) - 1);
  });

  it("reads an amount on Counting money's notes and coins", () => {
    const block = new RegExp(`const ${mode}[^=]*= \\{([\\s\\S]*?)\\n\\};`).exec(source)?.[1] ?? '';
    const notes = [...(/cashNotes: \[([^\]]*)\]/.exec(block)?.[1] ?? '').matchAll(/#[0-9a-f]{6}/gi)].map((m) => m[0]);
    expect(notes.length).toBeGreaterThan(5);
    for (const fill of [...notes, t.cashCoin]) expect(contrast(t.onCash, fill), `onCash on ${fill}`).toBeGreaterThanOrEqual(4.5);
  });

  it("reads ear training's numbers on their colors, and sees a flat one's outline", () => {
    const shades = (name: string) => [...(new RegExp(`const ${name} = \\{([^}]*)\\}`).exec(source)?.[1] ?? '').matchAll(/#[0-9a-f]{6}/gi)].map((m) => m[0]);
    const [fills, lines] = [shades('numberBlock'), shades(mode === 'light' ? 'numberLineLight' : 'numberBlock')];
    expect([fills.length, lines.length]).toEqual([7, 7]);
    for (const fill of fills) expect(contrast(t.onNumber, fill), `onNumber on ${fill}`).toBeGreaterThanOrEqual(4.5);
    for (const line of lines) expect(contrast(line, t.surface), `${line} on surface`).toBeGreaterThanOrEqual(3);
  });

  it("reads text on WaniKani's subject colors, on the wells drawn on them, and on the band at a card's foot", () => {
    for (const fill of ['wkRadical', 'wkKanji', 'wkVocab']) {
      for (const ink of ['onWk', 'onWkSoft']) {
        expect(contrast(over(t[ink], t[fill]), t[fill]), `${ink} on ${fill}`).toBeGreaterThanOrEqual(4.5);
        const well = over(t.wkWell, t[fill]);
        expect(contrast(over(t[ink], well), well), `${ink} on ${fill}'s well`).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrast(t.onWkMeaningBand, t.wkMeaningBand), 'the meaning band').toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.onWkReadingBand, t.wkReadingBand), 'the reading band').toBeGreaterThanOrEqual(4.5);
  });

  it('reads the label on a filled button', () => {
    expect(contrast(t.onAccent, t.accent), 'onAccent on accent').toBeGreaterThanOrEqual(4.5);
    for (const fill of ['again', 'good', 'easy']) expect(contrast(t.onRating, t[fill]), `onRating on ${fill}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.onHard, t.hard), 'onHard on hard').toBeGreaterThanOrEqual(4.5);
  });
});

// The card table and the paper on it (Today, Review): each is `light` or `dark` with its own colors laid over.
describe.each([['table', 'light'], ['table', 'dark'], ['paper', 'light'], ['paper', 'dark']] as const)('contrast on the card %s, %s', (look, mode) => {
  const suffix = mode === 'light' ? 'Light' : 'Dark';
  const own = tokens(`${look}${suffix}`);
  const t = { ...tokens(mode), ...own };
  const cards = tokens(`cards${suffix}`);

  it('reads the tokens it checks', () => {
    for (const name of ['bg', 'surface', 'text', 'textTertiary', 'accent', 'button', 'onButton', 'again', 'good']) expect(own[name], name).toMatch(/^#[0-9a-f]{6}$/i);
    for (const name of ['back', 'onBack', 'face', 'under']) expect(cards[name], name).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it.each(['text', 'textSecondary', 'textBody', 'textDim', 'accent', 'accentInk', 'danger', 'warning', 'warningInk', 'goodInk', 'countNew', 'countLearn', 'countDue'])('%s reads on the background and on a surface', (name) => {
    expect(contrast(t[name], t.bg), `${name} on bg`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t[name], t.surface), `${name} on surface`).toBeGreaterThanOrEqual(4.5);
  });

  it('reads text on a fill', () => {
    for (const name of ['text', 'textBody', 'textSecondary', 'accentInk']) {
      expect(contrast(t[name], over(t.fill, t.bg)), `${name} on fill`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t[name], t.raised), `${name} on raised`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(t.accentInk, over(t.accentFill, t.bg)), 'accentInk on accentFill').toBeGreaterThanOrEqual(4.5);
    for (const [ink, fill] of [['danger', 'dangerFill'], ['warningInk', 'warningFill'], ['goodInk', 'goodFill'], ['countNew', 'countNewFill'], ['countLearn', 'countLearnFill'], ['violetInk', 'violetFill']]) {
      expect(contrast(t[ink], over(t[fill], t.surface)), `${ink} on ${fill}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps the quiet tier at 3:1, and below the readable one', () => {
    for (const on of ['bg', 'surface']) {
      expect(contrast(t.textTertiary, t[on]), on).toBeGreaterThanOrEqual(3);
      expect(contrast(t.textTertiary, t[on]), on).toBeLessThan(contrast(t.textSecondary, t[on]) - 1);
    }
  });

  it('reads the label on a button, and on the card at the back of the pile', () => {
    expect(contrast(t.onButton, t.button), 'onButton on button').toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.onAccent, t.accent), 'onAccent on accent').toBeGreaterThanOrEqual(4.5);
    for (const fill of ['again', 'good']) expect(contrast(t.onRating, t[fill]), `onRating on ${fill}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(cards.onBack, cards.back), 'onBack on back').toBeGreaterThanOrEqual(4.5);
  });

  if (look === 'paper') {
    it("reads a form's name in its box, and shows its blank on the card at 3:1", () => {
      const bands = Object.entries(tokens('formBands'));
      expect(bands.length).toBeGreaterThan(5);
      const inks = tokens(mode === 'light' ? 'formBands' : 'formInksDark');
      for (const [name, fill] of bands) {
        expect(contrast('#ffffff', fill), name).toBeGreaterThanOrEqual(4.5);
        expect(contrast(inks[name], t.surface), name).toBeGreaterThanOrEqual(3);
      }
    });

    it("shows each Practice tool's symbol on its card, at 3:1", () => {
      const inks = Object.entries(tokens(`toolInks${suffix}`));
      expect(inks.length).toBeGreaterThan(5);
      for (const [name, ink] of inks) expect(contrast(ink, t.surface), name).toBeGreaterThanOrEqual(3);
    });

    it("reads the words on every book's cover, in a pill on it and on its button", () => {
      const covers = [...(/covers: \[([^\]]*)\]/.exec(source)?.[1] ?? '').matchAll(/#[0-9a-f]{6}/gi)].map((m) => m[0]);
      expect(covers.length).toBeGreaterThan(5);
      const cover = tokens('onCover');
      for (const color of covers) {
        expect(contrast(tokens('onMark').text, color), color).toBeGreaterThanOrEqual(4.5);
        expect(contrast(tokens('onMark').text, over(cover.accentFill, color)), `a pill on ${color}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(cover.onButton, cover.button), 'the button').toBeGreaterThanOrEqual(4.5);
    });

    it("reads a text's words on what marks them, and tells each mark from the page and from the line playing", () => {
      for (const mark of ['highlight', 'nameFill', 'spoken']) {
        for (const ink of ['text', 'accent']) expect(contrast(t[ink], t[mark]), `${ink} on ${mark}`).toBeGreaterThanOrEqual(4.5);
        for (const under of ['bg', 'fill']) expect(contrast(t[mark], t[under]), `${mark} on ${under}`).toBeGreaterThanOrEqual(1.08);
      }
    });

    it("tells a bar's two parts from the paper", () => {
      for (const name of ['chart', 'chartSecond']) expect(contrast(t[name], t.bg), name).toBeGreaterThanOrEqual(3);
    });

    it('reads the words on what a choice turns once it is marked', () => {
      const marked = tokens('onMark');
      for (const fill of ['again', 'good']) {
        for (const ink of ['text', 'textSecondary', 'accentInk']) expect(contrast(marked[ink], t[fill]), `${ink} on ${fill}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});
