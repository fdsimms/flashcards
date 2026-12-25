import { describe, expect, it } from 'vitest';
import { ghostBars, ghostWords, plainWords, splitTextStyle } from '../../src/core/ghost';

describe('a text style in a skeleton', () => {
  it('leaves what sets the letters on the words, and what places the text on the box around them', () => {
    const { box, words } = splitTextStyle({ fontSize: 17, lineHeight: 22, textAlign: 'center', color: '#000', marginTop: 4, flex: 1, minWidth: 40 });
    expect(words).toEqual({ fontSize: 17, lineHeight: 22, textAlign: 'center', color: '#000' });
    expect(box).toEqual({ marginTop: 4, flex: 1, minWidth: 40 });
  });
});

describe('the words in a text', () => {
  it('are its strings and numbers, and those of the elements in it', () => {
    expect(plainWords(['Level ', 12, { props: { children: [' of ', { props: { children: 60 } }] } }])).toBe('Level 12 of 60');
  });

  it('are none for what shows nothing', () => {
    expect(plainWords([null, undefined, false, true, { props: {} }, { props: null }])).toBe('');
  });
});

describe('the bars over a line of text', () => {
  const style = { fontSize: 17, lineHeight: 22 };

  it('are none where there are no words', () => {
    expect(ghostBars('', style)).toBeNull();
    expect(ghostBars('  ', style)).toBeNull();
  });

  it('sit in the middle of their line, and grow with the text size', () => {
    const bars = ghostBars('A label', style)!;
    expect(bars.inset * 2 + bars.height).toBeCloseTo(bars.line);
    const large = ghostBars('A label', { ...style, scale: 2 })!;
    expect(large.line).toBe(44);
    expect(large.height).toBeCloseTo(bars.height * 2);
  });

  it('are never taller than the line', () => {
    const bars = ghostBars('12', { fontSize: 40, lineHeight: 20 })!;
    expect(bars.height).toBe(20);
    expect(bars.inset).toBe(0);
  });

  it('stay on one line for a number, a short word and a text held to one line', () => {
    expect(ghostBars('1,234', style)!.wraps).toBe(false);
    expect(ghostBars('some words of the right length', { ...style, numberOfLines: 1 })!.wraps).toBe(false);
  });

  it('cover as many lines as the words could take, up to the most the text shows', () => {
    const long = ghostWords(400);
    expect(ghostBars(long, style)!.between).toHaveLength(8);
    expect(ghostBars(long, { ...style, numberOfLines: 3 })!.between).toHaveLength(1);
    expect(ghostBars(long, { ...style, numberOfLines: 2 })!.between).toHaveLength(0);
    expect(ghostBars('two words', style)!.between).toHaveLength(0);
  });
});

describe('the words standing in for some', () => {
  it('are about as long as asked, however long', () => {
    for (const n of [1, 6, 18, 40, 108, 109, 400]) {
      const { length } = ghostWords(n);
      expect(length).toBeLessThanOrEqual(n);
      expect(length).toBeGreaterThanOrEqual(n - 1);
    }
  });

  it('are Thai for Thai, whose lines are given more room', () => {
    expect(ghostWords(12, 'th')).toMatch(/^\p{Script=Thai}/u);
    expect(ghostWords(12, 'pl')).toMatch(/^[a-z ]+$/);
  });
});
