import { describe, expect, it } from 'vitest';
import type { Language } from '../../src/reader/api';
import { COURSES, courseUnitOf } from '../../src/tools/courses';
import { drillRank, drillRules, LAST, noteRank } from '../../src/tools/drillOrder';
import { drillStep, DRILL_STEPS, GRAMMAR_STEPS, stepIn } from '../../src/tools/skills';

const rank = (language: Language, id: string) => drillRank(language, drillStep(id)!);

describe('drillRank', () => {
  it("puts a unit's grammar first, then its sentences, then the next unit's grammar", () => {
    const [hello, family] = COURSES.th!;
    const order = [...hello.points.map((p) => `grammar-${p}`), ...hello.frames!.map((f) => `frames-th-${f}`), ...family.points.map((p) => `grammar-${p}`)];
    const ranks = order.map((id) => rank('th', id));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(new Set(ranks).size).toBe(ranks.length);
  });

  it("puts a ladder with the unit that lists its tool, after that unit's own cards and before the next unit's", () => {
    const unit = COURSES.th!.findIndex((u) => u.tools.some((t) => t.tool === 'time'));
    expect(unit).toBeGreaterThan(0);
    const cards = [...COURSES.th![unit].points.map((p) => `grammar-${p}`), ...(COURSES.th![unit].frames ?? []).map((f) => `frames-th-${f}`)].map((id) => rank('th', id));
    expect(rank('th', 'time-hours')).toBeGreaterThan(Math.max(...cards));
    expect(rank('th', 'time-hours')).toBeLessThan(rank('th', `grammar-${COURSES.th![unit + 1].points[0]}`));
  });

  it("puts a unit's Listening card, then its Replying card, after all its other cards and before the next unit's", () => {
    const unit = COURSES.th!.findIndex((u) => u.tools.some((t) => t.tool === 'time'));
    const { id } = COURSES.th![unit];
    expect(rank('th', `listening-${id}`)).toBeGreaterThan(rank('th', 'time-hours'));
    expect(rank('th', `replying-${id}`)).toBeGreaterThan(rank('th', `listening-${id}`));
    expect(rank('th', `replying-${id}`)).toBeLessThan(rank('th', `grammar-${COURSES.th![unit + 1].points[0]}`));
  });

  it('puts a typed form with the unit whose lesson explains it', () => {
    const unit = courseUnitOf('pl', 'grammar-pl.present')!;
    expect(rank('pl', 'tense-pl-present')).toBeGreaterThan(rank('pl', 'grammar-pl.present'));
    expect(rank('pl', 'tense-pl-present')).toBeLessThan(rank('pl', `grammar-${COURSES.pl![unit + 1].points[0]}`));
  });

  it('leaves what no unit teaches for last', () => {
    const outside = DRILL_STEPS.find((s) => s.group === 'frames' && stepIn(s, 'th') && courseUnitOf('th', s.id) === undefined)!;
    expect(drillRank('th', outside)).toBe(LAST);
  });

  it('starts with the grammar, in its own order, in a language with no course', () => {
    const german = GRAMMAR_STEPS.filter((s) => s.language === 'de').map((s) => drillRank('de', s));
    expect(german.length).toBeGreaterThan(1);
    expect(german).toEqual(german.map((_, i) => i));
    expect(rank('de', 'time-hours')).toBe(LAST);
  });

  it('puts a choice a lesson explains right after that lesson', () => {
    expect(rank('el', 'contrast-el-aspect')).toBeGreaterThan(rank('el', 'grammar-el.tha'));
    expect(rank('el', 'contrast-el-aspect')).toBeLessThan(rank('el', 'grammar-el.na'));
    expect(rank('es', 'contrast-es-past')).toBeGreaterThan(rank('es', 'grammar-es.imperfect'));
    expect(rank('el', 'contrast-el-see')).toBe(LAST);
  });

  it('puts each sound with the unit that practices its kind of sound', () => {
    const unitOf = (language: Language, group?: string) => COURSES[language]!.findIndex((u) => u.tools.some((t) => t.tool === 'hearing' && t.group === group));
    const inUnit = (language: Language, id: string) => Math.floor(rank(language, id) / 1_000_000);
    expect(inUnit('th', 'hearing-th-tones')).toBe(unitOf('th', 'tones'));
    expect(inUnit('th', 'hearing-th-vowel-length')).toBe(unitOf('th', 'vowels'));
    expect(inUnit('th', 'hearing-th-g-kh')).toBe(unitOf('th', 'consonants'));
    expect(unitOf('th', 'tones')).toBeLessThan(unitOf('th', 'consonants'));
    expect(inUnit('pl', 'hearing-pl-y-i')).toBe(unitOf('pl'));
    // No unit practices Russian's vowels, so ы or и comes with the first to practice any sound.
    expect(inUnit('ru', 'hearing-ru-y-i')).toBe(unitOf('ru', 'stress'));
    expect(inUnit('es', 'hearing-es-stress')).toBe(unitOf('es', 'stress'));
    expect(DRILL_STEPS.filter((s) => s.group === 'hearing' && stepIn(s, 'de')).map((s) => drillRank('de', s))).toEqual([LAST, LAST, LAST, LAST]);
  });

  it('gives every card a place', () => {
    for (const language of ['th', 'pl', 'es', 'ja', 'ru'] as const) {
      for (const step of DRILL_STEPS.filter((s) => stepIn(s, language))) expect(Number.isFinite(drillRank(language, step)), `${language} ${step.id}`).toBe(true);
    }
  });
});

it('drillRules reads the limit from Deck options and the place from the note', () => {
  const rules = drillRules(new Map([['Thai', { drillsPerDay: 3 }], ['Polish', { dailyGoal: 3, goalUnit: 'minutes' }]]), new Map());
  expect(rules.perDay('Thai')).toBe(3);
  expect(rules.perDay('Polish')).toBe(1);
  expect(noteRank({ tags: ['skill', 'skill::drill::grammar-th.to_be', 'skill::lang::th'] })).toBe(0);
  expect(noteRank({ tags: ['skill'] })).toBe(LAST);
});
