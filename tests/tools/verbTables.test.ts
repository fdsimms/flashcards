import { describe, expect, it } from 'vitest';
import { completeVerb, groupTitle, modelVerb, shapeLabels, tableLead, tableShape, tableTitle, tableVerb, wholeEndings } from '../../src/tools/verbTables';
import { verbGroup } from '../../src/tools/verbGroups';
import { SPANISH, verbNote, verbOf } from '../support/verbs';

describe("a tense's table", () => {
  it('has a row for each person, and columns where a man and a woman say it differently', () => {
    expect(tableShape('es', 'present')!.rows.map((r) => r.person)).toEqual(['yo (I)', 'tú (you)', 'él (he)', 'nosotros (we)', 'vosotros (you, plural)', 'ellos (they)']);
    expect(tableShape('ru', 'past')!.rows).toHaveLength(4);
    expect(tableShape('pl', 'past')).toMatchObject({ columns: ['Man', 'Woman'] });
    // One form for everyone: its verbs are the rows.
    expect(tableShape('nb', 'past')!.rows).toEqual([{ person: '', labels: ['jeg'] }]);
    expect(tableShape('es', 'made up')).toBeUndefined();
  });

  it('prints θα before the blank, and que before the person', () => {
    expect(tableTitle('el', 'future')).toBe('Future with θα');
    expect(tableLead('el', 'future')).toBe('θα');
    expect(tableShape('el', 'future')!.rows[0].person).toBe('εγώ (I)');
    expect(tableLead('es', 'present subjunctive')).toBeUndefined();
    expect(tableShape('es', 'present subjunctive')!.rows[2].person).toBe('que él (he)');
  });

  it('is headed by its tense, then its group', () => {
    expect(groupTitle('es', 'present', verbGroup('es', 'present', 'ir')!)).toBe('Present: -ir verbs');
    expect(groupTitle('es', 'future', verbGroup('es', 'future', 'all')!)).toBe('Future');
  });

  it("keeps an ending's hyphen on its line", () => {
    expect(wholeEndings('Take off -ar, not well-known (-er)')).toBe('Take off \u2011ar, not well-known (\u2011er)');
  });
});

describe("a verb's table", () => {
  it('makes the Polish past the Forms field leaves out', () => {
    const verb = tableVerb(verbOf(verbNote('pl', 'grać', { past: 'grałem grałam grał grała grali grały' })), 'pl', 'past')!;
    expect(shapeLabels(tableShape('pl', 'past')!).map((l) => verb.cells[l][0])).toEqual(['grałem', 'grałam', 'grałeś', 'grałaś', 'grał', 'grała', 'graliśmy', 'grałyśmy', 'graliście', 'grałyście', 'grali', 'grały']);
  });

  it('is complete only with every form, and is no table with none', () => {
    const all = verbOf(SPANISH.cantar);
    const some = { ...all, forms: all.forms.slice(2, 3) };
    expect(completeVerb(all, 'es', 'present')!.cells.nosotros).toEqual(['cantamos']);
    expect(tableVerb(some, 'es', 'present')!.cells).toEqual({ él: ['canta'] });
    expect(completeVerb(some, 'es', 'present')).toBeUndefined();
    expect(tableVerb(all, 'es', 'preterite')).toBeUndefined();
  });

  it('names the form its tense is made from', () => {
    const verb = verbOf(verbNote('es', 'cantar', { present: 'canto cantas canta cantamos cantáis cantan', 'present subjunctive': 'cante cantes cante cantemos cantéis canten' }));
    expect(tableVerb(verb, 'es', 'present subjunctive')!.base).toEqual({ name: 'Present with yo', form: 'canto' });
  });

  it("is made by its group's rule for a model verb", () => {
    expect(modelVerb('es', 'present', verbGroup('es', 'present', 'ir')!, 0)).toMatchObject({ entry: 'vivir', meaning: 'to live', cells: { yo: ['vivo'], nosotros: ['vivimos'] } });
    expect(modelVerb('pl', 'past', verbGroup('pl', 'past', 'all')!, 0).cells['wy (f)']).toEqual(['czytałyście']);
  });
});
