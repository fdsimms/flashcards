/**
 * React Native draws every `boxShadow`, and a box whose corners aren't all the same, through a mask, which iOS
 * renders off screen again on every frame: with a few in each row, Today's list didn't scroll smoothly. A card's or a
 * button's edge is a `Backing`, and a box rounded on one side a `HalfRound` (`src/ui/shapes.tsx`). The files below
 * draw one where only one or two are ever on screen, in a shape those can't make.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const UI = join(ROOT, 'src', 'ui');
const APP = join(ROOT, 'src', 'app');
const MASKED = /\bboxShadow:|\bborder(Top|Bottom)(Left|Right|Start|End)Radius:/;

const EXEMPT: Record<string, string> = {
  'src/ui/reader/Cover.tsx': 'the dashed outline of a book still to come, at the end of a row',
  'src/ui/reader/ReadWord.tsx': "a selected phrase's two ends",
  'src/ui/tools/bubble.ts': "a chat bubble's one squared corner, on a see-through color that two shapes would show through",
};

describe('shapes drawn through a mask', () => {
  const files = [UI, APP].flatMap((dir) => readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f)));
  const rel = (f: string) => relative(ROOT, f).split('\\').join('/');

  it('scans the screens', () => {
    expect(files.length).toBeGreaterThan(5);
    expect(files.some((f) => rel(f) === 'src/ui/kit.tsx')).toBe(true);
  });

  it('matches what it is meant to catch', () => {
    expect(MASKED.test('boxShadow: [{ offsetX: 0, offsetY: 5, blurRadius: 0, color: edge }]')).toBe(true);
    expect(MASKED.test('borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card')).toBe(true);
    expect(MASKED.test('borderRadius: radius.card, shadowRadius: 8')).toBe(false);
  });

  it('every exempt file still draws one', () => {
    const stale = Object.keys(EXEMPT).filter((f) => !MASKED.test(readFileSync(join(ROOT, f), 'utf8')));
    expect(stale).toEqual([]);
  });

  it('finds no other', () => {
    const hits = files.map(rel).filter((f) => !(f in EXEMPT) && MASKED.test(readFileSync(join(ROOT, f), 'utf8')));
    expect(hits).toEqual([]);
  });
});
