import { describe, expect, it } from 'vitest';
import { wordFormTable } from '../../src/tools/wordForms';
import type { Note } from '../../src/core/types';

const note = (fields: Record<string, string>): Note => ({ id: 'n', deck: 'Polski', type: 'omnilanguage', fields, tags: [] }) as unknown as Note;

const zloty = note({
  Entry: 'złoty',
  Meaning: 'golden',
  Forms: ['accusative · singular: złoty', 'accusative · plural: złote', 'nominative · plural: złote', 'genitive · singular: złotego'].join('<br>'),
});

describe('wordFormTable', () => {
  it('lays a noun out by case and number, the nominative first, with the asked and typed cells marked', () => {
    const t = wordFormTable(zloty, 'pl', 'accusative · plural', 'nominative · singular')!;
    expect(t.columns).toEqual(['Singular', 'Plural']);
    expect(t.rows.map((r) => [r.name, ...r.cells.map((c) => c.text)])).toEqual([
      ['Nominative', 'złoty', 'złote'],
      ['Accusative', 'złoty', 'złote'],
      ['Genitive', 'złotego', ''],
    ]);
    expect(t.rows[1].cells[1]).toMatchObject({ asked: true, typed: false });
    expect(t.rows[0].cells[0]).toMatchObject({ asked: false, typed: true });
  });

  it("shows only the asked tense of a verb", () => {
    const verb = note({ Entry: 'hablar', Forms: ['present · yo: hablo', 'present · tú: hablas', 'preterite · yo: hablé'].join('<br>') });
    const t = wordFormTable(verb, 'es', 'present · tú')!;
    expect(t.columns).toEqual([]);
    expect(t.rows.map((r) => r.cells[0].text)).toEqual(['hablo', 'hablas']);
    expect(t.title).toBe('Present');
  });

  it('is left out where a table would hold one form', () => {
    const verb = note({ Entry: 'tener', Forms: 'perfect · participle: tenido' });
    expect(wordFormTable(verb, 'es', 'perfect · participle')).toBeUndefined();
    expect(wordFormTable(zloty, 'pl', 'dative · plural')).toBeUndefined();
  });
});
