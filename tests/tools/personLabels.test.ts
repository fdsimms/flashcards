import { describe, expect, it } from 'vitest';
import type { Language } from '../../src/reader/api';
import { FORM_LABELS } from '../../src/tools/frames';
import { formLabel, formPills, personLabel } from '../../src/tools/personLabels';

describe('personLabel', () => {
  it("says who a verb is said by in English beside the language's own word", () => {
    expect(personLabel('pl', 'my')).toBe('my (we)');
    expect(personLabel('pl', 'ja (m)')).toBe('ja (I, a man)');
    expect(personLabel('ru', 'вы')).toBe('вы (you, plural)');
  });

  it("leaves what isn't a person of the language as it is", () => {
    expect(personLabel('pl', 'plural')).toBe('plural');
    expect(personLabel(undefined, 'my')).toBe('my');
    expect(personLabel('ja', 'my')).toBe('my');
  });

  it('knows every person a Forms line can name', () => {
    // The rest of a name's last part: a number, a verb form that has no person.
    const other = /^(plain|singular|plural|masculine|feminine|neuter|short|m|f|n|gerund|participle|perfective|imperfective|.*form.*)$/;
    for (const [language, labels] of Object.entries(FORM_LABELS)) for (const label of labels!) {
      const [tense, person] = label.split(' · ');
      if (person && /^(present|past|future|imperfect|preterite|conditional|subjunctive|perfect|pluperfect|imperative)/.test(tense) && language !== 'ja' && !other.test(person)) expect(personLabel(language as Language, person), `${language} ${label}`).not.toBe(person);
    }
  });

  it("puts it in a form's name", () => {
    expect(formLabel('pl', 'present · ty')).toBe('present, ty (you)');
    expect(formLabel('pl', 'accusative · singular')).toBe('accusative singular');
    expect(formLabel('ja', 'polite · past negative')).toBe('polite past negative');
    expect(formLabel('pl', undefined)).toBeUndefined();
  });

  it('makes a pill of the form and one of who says it', () => {
    expect(formPills('el', { group: 'future', label: 'εγώ' })).toEqual(['future with θα', 'εγώ (I)']);
    expect(formPills('es', { group: 'imperfect', label: 'yo / él' })).toEqual(['imperfect', 'yo (I) / él (he)']);
    expect(formPills('ja', { group: 'desire', label: 'plain' })).toEqual(['"want to" form (たい)']);
    expect(formPills('de', { group: '', label: 'gender' })).toEqual(['gender']);
    expect(formPills('es', { group: '', label: 'present · yo / imperative · tú' })).toEqual(['present, yo (I) / command, tú (you)']);
    expect(formPills(undefined, { group: 'present', label: 'yo' })).toEqual(['present', 'yo']);
  });
});
