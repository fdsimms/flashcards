import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pictureCatalog } from '../../../src/reader/picture/catalog';

const FILE = join(__dirname, '..', '..', '..', 'server', 'reader', 'src', 'franki_reader', 'picture_catalog.json');
const text = () => `${JSON.stringify(pictureCatalog(), null, 1)}\n`;

describe("the picture catalog the server's friend draws from", () => {
  // `npm run catalog:picture` sets this and rewrites the file.
  if (process.env.UPDATE_PICTURE_CATALOG) it('is rewritten', () => { writeFileSync(FILE, text()); });

  it('is the one things.ts makes now (run `npm run catalog:picture` after changing a thing)', () => {
    expect(readFileSync(FILE, 'utf8')).toBe(text());
  });

  it('says what a table can have on it, and that a person is never on one', () => {
    const { table, plate } = pictureCatalog().things;
    expect(table!.holds.on).toEqual(expect.arrayContaining(['cat', 'plate']));
    expect(table!.holds.on).not.toContain('man');
    expect(plate!.holds.on).toContain('shrimp');
    expect(plate!.holds.on).not.toContain('bowl');
  });
});
