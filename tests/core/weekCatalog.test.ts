import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { weekCatalog } from '../../src/core/weekCatalog';

const FILE = join(__dirname, '..', '..', 'server', 'mcp', 'franki_mcp', 'week_catalog.json');
const text = () => `${JSON.stringify(weekCatalog(), null, 1)}\n`;

describe("the week catalog the MCP's weekly_review reads", () => {
  // `npm run catalog:week` sets this and rewrites the file.
  if (process.env.UPDATE_WEEK_CATALOG) it('is rewritten', () => { writeFileSync(FILE, text()); });

  it('is the one week.ts makes now (run `npm run catalog:week` after changing a theme or a focus drill)', () => {
    expect(readFileSync(FILE, 'utf8')).toBe(text());
  });

  it('offers as a focus what has a drill: endings, gender, the tones Hearing sounds practices, and grammar points', () => {
    const { focusable } = weekCatalog();
    expect(focusable.nb).toContain('tone');
    expect(focusable.th).toEqual(expect.arrayContaining(['tone', 'vowel-length']));
    expect(focusable.pl).toEqual(expect.arrayContaining(['endings', 'gender']));
    expect(focusable.pl).not.toContain('tone');
    expect(focusable.pl).not.toContain('meaning');
    expect(focusable.es.some((k) => k.startsWith('grammar:'))).toBe(true);
  });
});
