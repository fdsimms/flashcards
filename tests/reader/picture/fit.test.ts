import { describe, expect, it } from 'vitest';
import { besideAtEnd, fitInTalk, fitPad, fitStage, menuFits, linesOverKeyboard, SHAPE, linesShow } from '../../../src/reader/picture/fit';

const at = (width: number, height: number, more: Partial<{ textScale: number; keyboard: number }> = {}) => fitInTalk({ width, height, textScale: 1, keyboard: 0, ...more });

describe('the lines under a picture', () => {
  it('are hidden in a strip too short to read, and shown with room for a line', () => {
    expect(linesShow(8)).toBe(false);
    expect(linesShow(60)).toBe(true);
  });
});

describe('the pictures over a conversation', () => {
  it('are one over the other on a phone', () => {
    for (const [w, h] of [[375, 812], [390, 844], [402, 874], [430, 932]] as const) expect(at(w, h).beside).toBe(false);
  });

  it('are side by side on a phone too small for that', () => {
    expect(at(375, 667).beside).toBe(true);
    expect(at(320, 693).beside).toBe(true);
  });

  it('are side by side while typing, and with large text', () => {
    expect(at(390, 844, { keyboard: 336 }).beside).toBe(true);
    expect(at(390, 844, { textScale: 1.35 }).beside).toBe(true);
    expect(at(390, 844, { textScale: 1.2 }).beside).toBe(false);
  });

  it('are side by side on an iPad, and leave the lines most of the height', () => {
    const wide = at(1366, 1024);
    expect(wide.beside).toBe(true);
    expect(wide.widest / SHAPE).toBeLessThan(1024 * 0.35);
    expect(at(1366, 1024, { keyboard: 400 }).widest).toBeLessThan(wide.widest);
  });

  it('never have to be made narrower on a phone', () => {
    expect(at(375, 667).widest).toBeGreaterThan(375 / 2);
    expect(at(390, 844, { keyboard: 336 }).widest).toBeGreaterThan(390 / 2);
  });
});

it('the menu is in two rows where there is room, in one on an iPad, and scrolls along on a small phone, while typing and with large text', () => {
  const at = (width: number, height: number, more = {}) => menuFits({ width, height, textScale: 1, keyboard: 0, ...more });
  expect([at(390, 844), at(375, 812), at(1024, 768)]).toEqual([{ across: 4, scrolls: false }, { across: 4, scrolls: false }, { across: 8, scrolls: false }]);
  expect([at(320, 568), at(375, 667), at(390, 844, { keyboard: 336 }), at(390, 844, { textScale: 1.5 })].map((m) => m.scrolls)).toEqual([true, true, true, true]);
});

it('what could be said at a stall is over the keyboard only where the picture still shows', () => {
  for (const [h, k] of [[812, 336], [844, 336]] as const) expect(linesOverKeyboard(h, k)).toBe(true);
  for (const [h, k] of [[568, 253], [667, 260]] as const) expect(linesOverKeyboard(h, k)).toBe(false);
});

it('How it went has them side by side only in a wide window', () => {
  expect(besideAtEnd(430)).toBe(false);
  expect(besideAtEnd(768)).toBe(true);
});

describe("a lesson's picture", () => {
  const pad = (width: number, height: number, more: Partial<{ textScale: number; keyboard: number }> = {}) => fitPad({ width, height, textScale: 1, keyboard: 0, ...more });
  it('is the whole width with the tutor in it on most phones, and the pad alone on a small one, while typing and with large text', () => {
    expect(pad(390, 844)).toEqual({ only: false, wide: 390 });
    expect(pad(320, 568).only).toBe(true);
    expect(pad(390, 844, { keyboard: 336 })).toEqual({ only: true, wide: 390 });
    expect(pad(390, 844, { textScale: 1.4 }).only).toBe(true);
  });
  it('leaves room for the lines on an iPad', () => {
    expect(pad(1024, 768).wide).toBeLessThan(500);
  });
});

describe('the place of a role-play', () => {
  it('is as wide as the page on a phone, and gives way to the keyboard', () => {
    expect(fitStage({ width: 390, height: 844, keyboard: 0 })).toBe(390);
    expect(fitStage({ width: 320, height: 568, keyboard: 0 })).toBe(271);
    expect(fitStage({ width: 390, height: 844, keyboard: 336 })).toBe(242);
    expect(fitStage({ width: 1024, height: 1366, keyboard: 0 })).toBe(651);
  });
});
