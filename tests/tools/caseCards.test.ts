import { describe, expect, it } from 'vitest';
import type { WordForm } from '../../src/core/forms';
import { CASE_LADDERS, caseMissing, caseStepId, caseTitle } from '../../src/tools/caseCards';
import { CASE_FORM_LABELS } from '../../src/tools/frames';
import { CASE_STEPS, drillQuestions, drillStep, hasDrills } from '../../src/tools/skills';
import { tenseQuestions, type TenseVerb } from '../../src/tools/tenseCards';

const form = (key: string, answers: string[], irregular = false): WordForm => {
  const [group, label] = key.split(' · ');
  return { key, group, label, answers, ...(irregular ? { irregular } : {}) };
};
const noun = (noteId: string, lines: [string, string][]): TenseVerb =>
  ({ noteId, entry: noteId, meaning: noteId, forms: lines.map(([key, answer]) => form(key, [answer])) });

const dom = noun('dom', [['nominative · singular', 'dom'], ['nominative · plural', 'domy'], ['genitive · singular', 'domu'], ['genitive · plural', 'domów']]);
const kot = noun('kot', [['nominative · singular', 'kot'], ['nominative · plural', 'koty'], ['genitive · singular', 'kota'], ['genitive · plural', 'kotów']]);
const lampa = noun('lampa', [['nominative · singular', 'lampa'], ['nominative · plural', 'lampy'], ['genitive · singular', 'lampy'], ['genitive · plural', 'lamp']]);

describe('the case ladders', () => {
  it('are Polish\'s seven cases, Russian\'s six (it has no vocative) and Greek\'s four, accusative or genitive first', () => {
    expect(CASE_LADDERS.pl).toEqual(['accusative', 'genitive', 'locative', 'instrumental', 'dative', 'nominative', 'vocative']);
    expect(CASE_LADDERS.ru).toEqual(['accusative', 'genitive', 'prepositional', 'instrumental', 'dative', 'nominative']);
    expect(CASE_LADDERS.el).toEqual(['genitive', 'accusative', 'nominative', 'vocative']);
    expect([hasDrills('declension', 'pl'), hasDrills('declension', 'de'), hasDrills('declension', 'es')]).toEqual([true, false, false]);
  });

  it('are a card per case, each after the one before, the nominative\'s asking the plural', () => {
    expect(CASE_STEPS.filter((s) => s.language === 'pl').map((s) => s.title)).toEqual(['Accusative', 'Genitive', 'Locative', 'Instrumental', 'Dative', 'Nominative plural', 'Vocative']);
    const gen = drillStep(caseStepId('pl', 'genitive'))!;
    expect([gen.id, gen.after, drillQuestions(gen)]).toEqual(['case-pl-genitive', 'case-pl-accusative', 4]);
    expect(caseTitle('prepositional')).toBe('Prepositional');
  });
});

describe('a case card\'s questions', () => {
  it('ask the case in the singular and the plural, and the nominative only in the plural', () => {
    const gen = tenseQuestions('pl', 'genitive', [dom, kot, lampa], [], 4, () => 0.3);
    expect(gen).toHaveLength(4);
    expect(new Set(gen.map((q) => q.person))).toEqual(new Set(['singular', 'plural']));
    const nom = tenseQuestions('pl', 'nominative', [dom, kot, lampa], [], 4, () => 0.3);
    expect(nom.map((q) => q.key)).toEqual(['nominative · plural', 'nominative · plural', 'nominative · plural']);
  });

  it('wait for three nouns with the case filled in, and keep going with two', () => {
    expect(caseMissing('pl', 'genitive', [dom], false)).toBe('2 more nouns with the genitive filled in');
    expect(caseMissing('pl', 'genitive', [dom, kot], false)).toBe('1 more noun with the genitive filled in');
    expect(caseMissing('pl', 'genitive', [dom, kot], true)).toBeUndefined();
    expect(caseMissing('pl', 'locative', [dom, kot, lampa], true)).toBe('3 more nouns with the locative filled in');
  });
});

describe('the case forms a sentence frame can ask for', () => {
  it('are the cases the case cards ask, each in the singular and the plural', () => {
    expect(Object.keys(CASE_FORM_LABELS).sort()).toEqual(Object.keys(CASE_LADDERS).sort());
    for (const [language, cases] of Object.entries(CASE_LADDERS)) {
      const labels = CASE_FORM_LABELS[language as keyof typeof CASE_FORM_LABELS] ?? [];
      expect([...labels].sort(), language).toEqual(cases!.flatMap((c) => [`${c} · singular`, `${c} · plural`]).sort());
    }
  });
});
