import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENGLISH_NOUNS } from '../../src/tools/englishNouns';
import { FRAME_CATEGORIES, NO_CATEGORY, categoryTagOf } from '../../src/tools/frames';

/**
 * The frame categories are written out in three places that can't import each other: the app (frames.ts),
 * the MCP's lint (omnilanguage.py `CATEGORY_TAGS`) and Read & Listen's note drafting (note_queue.py
 * `CATEGORIES`). A category added to one and not the others would be tagged, flagged or drafted wrongly
 * without anything failing, so this reads the other two and compares.
 */
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const list = (source: string, name: string): string[] => {
  const found = new RegExp(`^${name} = \\(([^)]*)\\)`, 'm').exec(source);
  if (!found) throw new Error(`${name} not found`);
  return [...found[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
};

describe('the frame categories', () => {
  const app = [...FRAME_CATEGORIES, NO_CATEGORY];

  it('are the same in the MCP lint', () => {
    expect(list(read('server/mcp/franki_mcp/omnilanguage.py'), 'CATEGORY_TAGS')).toEqual(app.map((c) => `cat::${c}`));
  });

  it("are the same in Read & Listen's note drafting", () => {
    expect(list(read('server/reader/src/franki_reader/note_queue.py'), 'CATEGORIES')).toEqual(app);
  });

  it('come with the same kinds of English noun in all three', () => {
    expect(list(read('server/mcp/franki_mcp/omnilanguage.py'), 'ENGLISH_NOUN_TAGS')).toEqual(ENGLISH_NOUNS.map((n) => `en::${n}`));
    expect(list(read('server/reader/src/franki_reader/note_queue.py'), 'ENGLISH_NOUNS')).toEqual([...ENGLISH_NOUNS]);
  });

  it('become a tag, and anything else does not', () => {
    for (const c of app) expect(categoryTagOf(c)).toBe(`cat::${c}`);
    expect(categoryTagOf('building')).toBeUndefined();
    expect(categoryTagOf('')).toBeUndefined();
    expect(categoryTagOf(undefined)).toBeUndefined();
  });
});
