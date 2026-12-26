import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Language } from '../../src/reader/api';
import { adjectiveRows } from '../../src/tools/adjectiveRows';
import { isAdjectives, isPhrases } from '../../src/tools/lessonKeys';
import { groupedTenses, groupOf, groupTyped, labelsMadeBy, modelForms, tenseGroups, tenseLabels, verbGroup } from '../../src/tools/verbGroups';
import { SPANISH, verbNote, verbOf } from '../support/verbs';

const LANGUAGES: Language[] = ['es', 'fr', 'de', 'pl', 'ru', 'el', 'nb', 'ja'];
// A phrase lesson's group has no models of its own: its phrases come from the deck (phraseLessons.test.ts).
const every = LANGUAGES.flatMap((language) => groupedTenses(language).filter((tense) => !isPhrases(tense)).flatMap((tense) => tenseGroups(language, tense).map((group) => ({ language, tense, group }))));
const groupIn = (language: Language, tense: string, entry: string, words: string) => groupOf(language, tense, verbOf(verbNote(language, entry, { [tense]: words })))?.id;

describe('verb groups', () => {
  it('make the forms of the verbs and nouns their lessons show', () => {
    // The fixture was read through by eye: a changed rule shows here as a changed form.
    const written = readFileSync(join(__dirname, '../fixtures/verb-group-models.txt'), 'utf8').trim().split('\n');
    expect(every.map(({ language, tense, group }) =>
      `${language} ${tense} | ${group.id} | ${group.models.map((m, i) => `${m.entry}: ${Object.values(modelForms(language, tense, group, i)).map((a) => a.join('/')).join(', ')}`).join('; ')}`)).toEqual(written);
  });

  it('fill every line of the tense, and hold their own models', () => {
    for (const { language, tense, group } of every) {
      group.models.forEach((m, i) => {
        const made = modelForms(language, tense, group, i);
        expect(Object.keys(made), `${language} ${tense} ${m.entry}`).toEqual(tenseLabels(language, tense));
        const forms = [...Object.entries(made).map(([label, answers]) => ({ key: isAdjectives(tense) ? adjectiveRows(tense).find((r) => r.label === label)!.keys[0] : `${tense} · ${label}`, group: tense, label, answers })), ...Object.entries(m.from ?? {}).map(([key, form]) => ({ key, group: '', label: '', answers: [form] }))];
        expect(groupOf(language, tense, { entry: m.entry, forms } as never)?.id, `${language} ${tense} ${m.entry}`).toBe(group.id);
      });
    }
  });

  it('have an id of their own in their tense, and a name wherever a tense has more than one', () => {
    for (const language of LANGUAGES) for (const tense of groupedTenses(language)) {
      const groups = tenseGroups(language, tense);
      expect(new Set(groups.map((g) => g.id)).size).toBe(groups.length);
      if (groups.length > 1) expect(groups.every((g) => g.name), `${language} ${tense}`).toBe(true);
      // The plain endings come before the verbs that change some of them.
      expect(groups[0].change, `${language} ${tense}`).toBeUndefined();
      expect(verbGroup(language, tense, groups[0].id)).toBe(groups[0]);
      expect(tenseLabels(language, tense).length).toBeGreaterThan(0);
    }
  });

  it("aren't given to a tense with nothing to learn verb by verb", () => {
    expect(tenseGroups('es', 'made up')).toEqual([]);
    expect(tenseGroups('th', 'present')).toEqual([]);
  });
});

describe("a verb's group", () => {
  it('is the one whose rule gives every form it has', () => {
    expect(Object.fromEntries(Object.entries(SPANISH).map(([entry, note]) => [entry, groupOf('es', 'present', verbOf(note))?.id]))).toEqual({
      cantar: 'ar', lavar: 'ar', barrer: 'er', correr: 'er', subir: 'ir', cerrar: 'ie', tener: undefined, ser: undefined,
    });
  });

  it('tells the Polish and Russian verbs that drop their -ow- or -ов- from the plain ones', () => {
    expect(groupIn('pl', 'present', 'pytać', 'pytam pytasz pyta pytamy pytacie pytają')).toBe('am');
    expect(groupIn('pl', 'present', 'gotować', 'gotuję gotujesz gotuje gotujemy gotujecie gotują')).toBe('uje');
    expect(groupIn('pl', 'present', 'interesować się', 'interesuję interesujesz interesuje interesujemy interesujecie interesują')).toBe('uje');
    expect(groupIn('ru', 'present', 'танцевать', 'танцую танцуешь танцует танцуем танцуете танцуют')).toBe('овать');
    expect(groupIn('ru', 'present', 'знать', 'знаю знаешь знает знаем знаете знают')).toBe('ать');
  });

  it('looks past a pronoun and a part that comes off', () => {
    expect(groupIn('es', 'present', 'lavarse', 'lavo lavas lava lavamos laváis lavan')).toBe('ar');
    const forms = (lines: string[]) => lines.map((form, i) => ({ key: `present · ${tenseLabels('de', 'present')[i]}`, group: 'present', label: tenseLabels('de', 'present')[i], answers: [form] }));
    expect(groupOf('de', 'present', { entry: 'zumachen', forms: forms(['mache zu', 'machst zu', 'macht zu', 'machen zu', 'macht zu', 'machen zu']) } as never)?.id).toBe('reg');
  });

  it('is told by the forms a verb has, and is none for a tense it has no forms in', () => {
    const some = verbOf(SPANISH.cerrar);
    expect(groupOf('es', 'present', { entry: 'cerrar', forms: some.forms.slice(0, 1) })?.id).toBe('ie');
    expect(groupOf('es', 'preterite', some)).toBeUndefined();
  });
});

describe('a form of another group', () => {
  const typed = (entry: keyof typeof SPANISH, label: string, answer: string) => groupTyped('es', 'present', verbOf(SPANISH[entry]), label, answer)?.id;

  it('is told from any other mistake', () => {
    expect(typed('barrer', 'nosotros', 'barrimos')).toBe('ir');
    expect(typed('subir', 'nosotros', 'subemos')).toBe('er');
    expect(typed('cantar', 'él', 'cante')).toBe('er');
    expect(typed('cerrar', 'yo', 'cerro')).toBe('ar');
    expect(typed('barrer', 'nosotros', 'barren')).toBeUndefined();
    expect(typed('barrer', 'nosotros', '')).toBeUndefined();
    // Tener is in no group, so there's no other group's form of it.
    expect(typed('tener', 'yo', 'teno')).toBeUndefined();
  });

  it("knows which of a verb's own forms a rule does give", () => {
    expect(labelsMadeBy('es', 'present', verbGroup('es', 'present', 'er')!, verbOf(SPANISH.tener))).toEqual(['nosotros', 'vosotros']);
    expect(labelsMadeBy('es', 'present', verbGroup('es', 'present', 'ar')!, verbOf(SPANISH.tener))).toBeUndefined();
  });
});
