import { describe, expect, it } from 'vitest';
import { formBand, formHue, questionBand } from '../../src/tools/formBand';
import { CASE_FORM_LABELS, FORM_LABELS } from '../../src/tools/frames';

describe('formHue', () => {
  it('has a color for every tense and case the forms fill writes', () => {
    const groups = [...Object.values(FORM_LABELS), ...Object.values(CASE_FORM_LABELS)].flatMap((labels) => labels.map((l) => l.split(' · ')[0]));
    expect([...new Set(groups)].filter((g) => !formHue(g))).toEqual([]);
  });

  it('tells apart the forms of one language that are mistaken for each other', () => {
    expect(formHue('preterite')).not.toBe(formHue('imperfect'));
    for (const labels of [...Object.values(CASE_FORM_LABELS)]) {
      const cases = [...new Set(labels.map((l) => l.split(' · ')[0]))];
      expect(new Set(cases.map(formHue)).size).toBe(cases.length);
    }
  });
});

describe('formBand', () => {
  it('names the language and the form', () => {
    expect(formBand('es', 'preterite', 'yo')).toEqual({ hue: 'orange', name: 'Spanish preterite' });
    expect(formBand(undefined, 'genitive')).toEqual({ hue: 'orange', name: 'Genitive' });
  });

  it('is none for a group that is no tense or case', () => {
    expect(formBand('es', 'gender', 'gender')).toBeUndefined();
    expect(formBand('es', '', 'plural')).toBeUndefined();
  });

  it("doesn't say the case a preposition question asks for", () => {
    expect(questionBand('de', { tense: 'dative', person: 'singular', prompt: 'mit + der alte Mann' })).toBeUndefined();
  });
});
