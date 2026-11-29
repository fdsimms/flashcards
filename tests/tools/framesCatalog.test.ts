import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { framesCatalog } from '../../src/tools/framesCatalog';

const FILE = join(__dirname, '..', '..', 'server', 'mcp', 'franki_mcp', 'frames_catalog.json');
const text = () => `${JSON.stringify(framesCatalog(), null, 1)}\n`;

describe("the frames catalog the MCP's frame tools read", () => {
  // `npm run catalog:frames` sets this and rewrites the file.
  if (process.env.UPDATE_FRAMES_CATALOG) it('is rewritten', () => { writeFileSync(FILE, text()); });

  it('is the one the app makes now (run `npm run catalog:frames` after changing a frame, a theme or a kind of word)', () => {
    expect(readFileSync(FILE, 'utf8')).toBe(text());
  });

  it('holds only the app\'s own frames, however many the owner has added', () => {
    expect(framesCatalog().frames.some((f) => f.id.startsWith('u-'))).toBe(false);
  });
});
