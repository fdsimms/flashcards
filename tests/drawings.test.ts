import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allDrawings } from '../drawings';
import { flat, flatten, placed } from '../drawings/flatten';
import { drawingShapes, SHAPES_BOX } from '../src/core/noteIcon';
import { E, F, G, L, P, R } from '../src/reader/picture/ink';

const FILE = join(__dirname, '../server/speech/franki_speech/drawings.json');

describe('the drawings for cards', () => {
  const all = allDrawings();

  it('are where the server finds them, as they are now (npm run catalog:drawings)', () => {
    const written = `{\n${Object.entries(all).map(([name, d]) => `${JSON.stringify(name)}: ${JSON.stringify(d)}`).join(',\n')}\n}\n`;
    if (process.env.UPDATE_DRAWINGS) writeFileSync(FILE, written);
    expect(readFileSync(FILE, 'utf8')).toBe(written);
  });

  it('are each named as they are looked up, drawn by a card, and inside the box', () => {
    for (const [name, value] of Object.entries(all)) {
      expect(name).toMatch(/^[a-z]+(-[a-z]+)*$/);
      const shapes = drawingShapes(value);
      expect(shapes, name).not.toBeNull();
      // An arc's radii and flags aren't points. A curve's handles may pass the edge a little.
      const points = shapes!.flatMap((x) => [...x.d.matchAll(/([A-Y])([^A-Z]*)/g)].flatMap(([, letter, list]) => {
        const numbers = list!.split(/[\s,]+/).filter(Boolean).map(Number);
        return letter === 'A' ? numbers.filter((_, i) => i % 7 > 4) : numbers;
      }));
      expect(Math.min(...points), name).toBeGreaterThanOrEqual(-3);
      expect(Math.max(...points), name).toBeLessThanOrEqual(SHAPES_BOX + 3);
    }
  });
});

describe('flatten', () => {
  it('writes a shape as its fill, its line and its path, in the box', () => {
    expect(flat(P('M0,0 h10 v-5Z', '#FFFFFF'))).toBe('#fff~2.4 M60,112H70V107Z');
    expect(flat(F('M0,0 L1,1Z', '#dd4b3e'))).toBe('#dd4b3e M60,112L61,113Z');
    expect(flat(L('M0,0 C1,-1 2,-2 3,-3', '#ffffff', 3))).toBe('~3#fff M60,112C61,111 62,110 63,109');
    expect(flat(R(-60, -112, 120, 10, '#fff') + E(0, -52, 5, 4, '#000', 0))).toBe('#fff M0,0H120V10H0Z|#000 M55,60A5 4 0 1 1 65,60 5 4 0 1 1 55,60Z');
  });

  it('moves, scales and turns what is in a group, and its outline with it', () => {
    expect(flatten(G('translate(10,20) scale(.5)', P('M2,2 H6 V8Z', '#f00000', 4)), 0, 0)).toBe('#f00000~2 M11,21H13V24Z');
    expect(flatten(G('translate(10,0)', G('rotate(90)', L('M0,0 H5 V5'))), 0, 0)).toBe('~2 M10,0L10,5 5,5');
    expect(flatten(G('scale(-1,1)', F('M1,1 A2,1 30 0 1 3,3Z', '#123456')), -10, 0)).toBe('#123456 M9,1A2 1 150 0 0 7,3Z');
  });

  it('reads relative paths and commands said once for several points', () => {
    expect(placed('m1,1 2,0 0,2 m1,1 h1 1', [1, 0, 0, 1, 0, 0])).toBe('M1,1L3,1 3,3M4,4H5 6');
    expect(placed('M0,0 l1.04-2.5.5.5zl1,1', [1, 0, 0, 1, 0, 0])).toBe('M0,0L1,-2.5 1.5,-2ZL1,1');
  });

  it("refuses what a card can't draw", () => {
    for (const bad of ['<text>a</text>', '<path d="M0,0" fill="#fff" opacity=".5"/>', '<path d="M0,0 Q1,1" fill="#fff"/>', '<g><path d="M0,0" fill="#fff"/>', G('scale(2,1)', E(0, 0, 1, 1, '#fff')), G('skewX(3)', '')]) expect(() => flatten(bad, 0, 0), bad).toThrow();
  });
});
