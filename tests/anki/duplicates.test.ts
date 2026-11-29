import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fieldNames, findDuplicates } from '../../src/anki/duplicates';

const V = JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'anki', 'upkeep-vectors.json'), 'utf8'));
const STORED: { fields: string[] }[] = V.cases.find((c: { kind: string }) => c.kind === 'clearUnused').notes;
const notes = STORED.map((n, i) => ({ id: String(i), fields: { Front: n.fields[0], Back: n.fields[1] } }));

describe("Find Duplicates, as Anki's find_dupes", () => {
  for (const d of V.duplicates as { field: string; groups: { value: string; notes: number[] }[] }[]) {
    it(`groups the notes by ${d.field}`, () => {
      expect(findDuplicates(notes, d.field).map((g) => ({ value: g.value, notes: g.notes.map((n) => Number(n.id)) }))).toEqual(d.groups);
    });
  }

  it('lists each field name once, case aside', () => {
    expect(fieldNames([{ fields: ['Front', 'Back'] }, { fields: ['front', 'Entry'] }])).toEqual(['Back', 'Entry', 'Front']);
  });
});
