import { describe, expect, it } from 'vitest';
import { cutOut, drawingPaths, drawingShapes, INK, isEmoji, MAX_DRAWING_LENGTH, MAX_PATHS, MAX_SHAPES, MAX_SHAPES_LENGTH, notePicture, parsePicture, SHAPES_BOX, SIGN_BOX, SIGNS } from '../../src/core/noteIcon';

describe('isEmoji', () => {
  it('takes one emoji, built of one code point or several', () => {
    for (const e of ['🐘', '☂️', '👨‍⚕️', '🇹🇭', '🔑']) expect(isEmoji(e), e).toBe(true);
  });
  it('refuses words, an emoji with words, a run of them, and a bare joiner', () => {
    for (const e of ['', 'umbrella', '☂️ umbrella', '🐘'.repeat(9), '\ufe0f', 'M3 12']) expect(isEmoji(e), e).toBe(false);
  });
});

describe('drawingPaths', () => {
  it('splits path data on bars', () => {
    expect(drawingPaths('M3 12a9 9 0 0 1 18 0z | M12 12v7a2 2 0 0 1-4 0')).toEqual(['M3 12a9 9 0 0 1 18 0z', 'M12 12v7a2 2 0 0 1-4 0']);
    expect(drawingPaths('m1.5,2e1 l-3 4')).toEqual(['m1.5,2e1 l-3 4']);
  });
  it('refuses anything that is not path data: markup, words, an empty path, too many or too long', () => {
    for (const bad of ['', '<svg><path d="M0 0"/></svg>', 'M0 0" onload="x', 'L3 4', 'M0 0||M1 1', 'umbrella', 'M0 0;alert(1)']) expect(drawingPaths(bad), bad).toBeNull();
    expect(drawingPaths(Array.from({ length: MAX_PATHS + 1 }, () => 'M0 0').join('|'))).toBeNull();
    expect(drawingPaths(`M0 0${' 1'.repeat(MAX_DRAWING_LENGTH)}`)).toBeNull();
  });
});

describe('drawingShapes', () => {
  it('reads each shape as its fill, its line and its path', () => {
    expect(drawingShapes('#dd4b3e~2.4 M1,1H9Z|#fff M1,1H9Z | ~3 M0,0L4,4|~3.2#fff M0,0L4,4|#fff~2#123456 M0,0Z')).toEqual([
      { d: 'M1,1H9Z', fill: '#dd4b3e', line: { color: INK, width: 2.4 } },
      { d: 'M1,1H9Z', fill: '#fff' },
      { d: 'M0,0L4,4', line: { color: INK, width: 3 } },
      { d: 'M0,0L4,4', line: { color: '#fff', width: 3.2 } },
      { d: 'M0,0Z', fill: '#fff', line: { color: '#123456', width: 2 } },
    ]);
  });
  it('refuses a shape with no paint, one that starts from the last, and anything else', () => {
    for (const bad of ['', '#dd4b3e', ' M0,0', '#dd4b3e m0,0', 'red M0,0', '#dd4b3 M0,0', '#fff M0,0|M1,1', '#fff M0,0" onload="x', '#fff M0,0||#fff M0,0', 'url(#a) M0,0']) expect(drawingShapes(bad), bad).toBeNull();
    expect(drawingShapes(Array.from({ length: MAX_SHAPES + 1 }, () => '#fff M0,0').join('|'))).toBeNull();
    expect(drawingShapes(`#fff M0,0${' 1'.repeat(MAX_SHAPES_LENGTH)}`)).toBeNull();
  });
});

describe('cutOut', () => {
  it('is one path for what is filled and one for each width of line, each wider than what it goes around', () => {
    const shapes = drawingShapes('#fff~2.4 M0,0H9Z|~3#fff M1,1L2,2|#000 M3,3H9Z|~13 M4,4L5,5|~3 M6,6L7,7')!;
    expect(cutOut(shapes)).toEqual([{ d: 'M0,0H9Z M3,3H9Z', filled: true, width: 9.4 }, { d: 'M1,1L2,2 M6,6L7,7', filled: false, width: 10 }, { d: 'M4,4L5,5', filled: false, width: 20 }]);
    expect(cutOut(drawingShapes('#fff M0,0H9Z')!)).toEqual([{ d: 'M0,0H9Z', filled: true, width: 7 }]);
  });
});

describe('parsePicture', () => {
  it('reads an emoji or a drawing, and nothing else', () => {
    expect(parsePicture(' 🐘 ')).toEqual({ emoji: '🐘' });
    expect(parsePicture('M3 12h18')).toEqual({ paths: ['M3 12h18'] });
    expect(parsePicture(' #fff M0,0H9Z ')).toEqual({ shapes: [{ d: 'M0,0H9Z', fill: '#fff' }] });
    expect(parsePicture('elephant')).toBeNull();
    expect(parsePicture('')).toBeNull();
  });
});

describe('notePicture', () => {
  const shapes = [{ d: 'M0,0H9Z', fill: '#fff' }];

  it("puts a verb's drawing on an arrow and an adjective's on a tag, and any other word's on nothing", () => {
    expect(notePicture('#fff M0,0H9Z', 'verb')).toEqual({ shapes, sign: 'verb' });
    expect(notePicture('#fff M0,0H9Z', ' Adjective ')).toEqual({ shapes, sign: 'adjective' });
    for (const kind of ['noun', 'adverb', 'phrase', '']) expect(notePicture('#fff M0,0H9Z', kind), kind).toEqual({ shapes });
  });

  it('leaves an emoji and a line drawing as they are', () => {
    expect(notePicture('🏊', 'verb')).toEqual({ emoji: '🏊' });
    expect(notePicture('M3 12h18', 'verb')).toEqual({ paths: ['M3 12h18'] });
    expect(notePicture('', 'verb')).toBeNull();
  });

  it('draws each sign inside its box, around the drawing', () => {
    const [left, top, width, height] = SIGN_BOX;
    for (const [name, { shape }] of Object.entries(SIGNS)) {
      // Where the outline goes, without the hole in the tag.
      const xs: number[] = [], ys: number[] = [];
      for (const [, letter, list] of shape.d.split('Z')[0]!.matchAll(/([A-Z])([^A-Z]*)/g)) {
        const n = list!.trim().split(/[\s,]+/).map(Number);
        if (letter === 'V') ys.push(...n); else if (letter === 'H') xs.push(...n); else n.forEach((x, i) => (i % 2 ? ys : xs).push(x));
      }
      const edge = shape.line!.width / 2;
      expect(Math.min(...xs) - edge, name).toBeGreaterThanOrEqual(left);
      expect(Math.max(...xs) + edge, name).toBeLessThanOrEqual(left + width);
      expect(Math.min(...ys) - edge, name).toBeGreaterThanOrEqual(top);
      expect(Math.max(...ys) + edge, name).toBeLessThanOrEqual(top + height);
      expect(Math.min(...ys) + edge, name).toBeLessThan(0);
      expect(Math.max(...ys) - edge, name).toBeGreaterThan(SHAPES_BOX);
    }
  });
});
