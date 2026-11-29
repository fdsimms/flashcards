import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkMedia } from '../../src/anki/mediaCheck';

/** What Anki's own Check Media reports for the same folder and notes (make-media-check-vectors.py). */
const V = JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'anki', 'media-check-vectors.json'), 'utf8'));

describe("Check Media, as Anki's", () => {
  it('finds the unused files and the missing ones', () => {
    const files = Object.entries(V.files as Record<string, number>).map(([name, size]) => ({ name, size }));
    const notes = (V.fields as string[][]).map((f, i) => ({ id: String(i), fields: { Front: f[0], Back: f[1] } }));
    const r = checkMedia(files, notes);
    expect(r.unused).toEqual(V.unused);
    expect(r.missing.map((m) => m.name)).toEqual(V.missing);
    expect(r.missing.find((m) => m.name === 'gone.png')!.noteIds).toEqual(['2']);
  });

  it("never calls Anki's LaTeX images unused, and skips a link", () => {
    const r = checkMedia([{ name: 'latex-0a1b2c.png', size: 3 }], [{ id: '1', fields: { Front: '<img src="https://example.org/x.png">' } }]);
    expect(r).toEqual({ unused: [], missing: [] });
  });
});
