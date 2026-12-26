import { describe, expect, it } from 'vitest';
import { ownVerb } from '../../src/tools/verbOnItsOwn';
import { teachingIn } from '../../src/tools/verbTeaching';
import { SPANISH, verbNote, verbOf } from '../support/verbs';

const verbs = Object.values(SPANISH).map(verbOf);
const groups = ['es|present|ar', 'es|present|er', 'es|present|ir', 'es|present|ie'];
const own = (entry: keyof typeof SPANISH, done = groups) => ownVerb(teachingIn('es', verbs, done), verbOf(SPANISH[entry]), 'present');

describe('a verb learned on its own', () => {
  it('says which of its forms are the usual ones, and marks the rest', () => {
    const tener = own('tener')!;
    expect(tener.lines).toEqual(["tener isn't in any group, so it's learned on its own.", 'Only nosotros and vosotros take the usual -er forms.']);
    expect([...tener.unusual]).toEqual(['yo', 'tú', 'él', 'ellos']);
    expect(tener.ending).toBe('-er');
    expect(own('ser')).toMatchObject({ lines: [expect.any(String), 'None of its forms are the usual -er forms.'], unusual: new Set() });
  });

  it('is compared only with the groups practiced', () => {
    expect(own('tener', [])!.lines).toHaveLength(1);
  });

  it('has a row for each form it has, and no other', () => {
    const rain = verbOf(verbNote('es', 'tronar', { present: 'x x truena* x x x' }));
    const some = { ...rain, forms: rain.forms.filter((f) => f.label === 'él') };
    expect(ownVerb(teachingIn('es', [...verbs, some], groups), some, 'present')?.shape.rows.map((r) => r.labels[0])).toEqual(['él']);
  });

  it('is shown once, and never for a verb of a group', () => {
    expect(own('tener', [...groups, 'es|present|=tener'])).toBeUndefined();
    expect(own('cantar')).toBeUndefined();
    expect(ownVerb(teachingIn('es', verbs, groups), verbOf(SPANISH.tener), 'preterite')).toBeUndefined();
  });
});
