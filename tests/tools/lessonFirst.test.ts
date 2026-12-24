import { describe, expect, it } from 'vitest';
import type { Language } from '../../src/reader/api';
import type { Card, Note } from '../../src/core/types';
import { GRAMMAR_POINTS, grammarPoint } from '../../src/core/grammar';
import { LESSON_NAMES, lessonStepId, neededPoints, pointInLine, wordsToCome } from '../../src/tools/lessonFirst';
import { DRILL_STEPS, type SkillCardState } from '../../src/tools/skills';

describe('lessonStepId', () => {
  it('finds the point named after the case or tense, or the one that teaches it under another name', () => {
    expect(lessonStepId('pl', 'accusative')).toBe('grammar-pl.accusative');
    expect(lessonStepId('pl', 'nominative')).toBe('grammar-pl.plural');
    expect(lessonStepId('ja', 'te-form')).toBe('grammar-ja.te_kudasai');
    expect(lessonStepId('pl', 'nothing')).toBeUndefined();
  });

  it('names only points and drills there are', () => {
    const drills = new Set(DRILL_STEPS.flatMap((s) => ('tense' in s && 'language' in s ? [`${s.language}|${s.tense}`] : [])));
    for (const [language, names] of Object.entries(LESSON_NAMES)) for (const [drill, point] of Object.entries(names!)) {
      expect(grammarPoint(point)?.language, point).toBe(language as Language);
      expect(drills.has(`${language}|${drill}`), `${language} ${drill}`).toBe(true);
    }
  });
});

describe('neededPoints', () => {
  const el = (stepId: string, over: Partial<SkillCardState> = {}): SkillCardState => ({ id: stepId, stepId, language: 'el', suspended: true, settled: false, fresh: true, ...over });
  const tha = el('grammar-el.tha');
  const needed = (past: Partial<SkillCardState>) => neededPoints(tha, [tha, el('grammar-el.past', past)]);

  it('is the simple past for θα, until its next review is a week or more out', () => {
    expect(needed({})).toEqual(['el.past']);
    expect(needed({ suspended: false })).toEqual(['el.past']);
    expect(needed({ suspended: false, fresh: false })).toEqual(['el.past']);
    expect(needed({ suspended: false, fresh: false, settled: true })).toEqual([]);
  });

  it("leaves out a point that isn't in the deck, was stopped, is paused, or can't start for want of words", () => {
    expect(neededPoints(tha, [tha])).toEqual([]);
    expect(needed({ setAside: 'stopped' })).toEqual([]);
    expect(needed({ paused: true })).toEqual([]);
    expect(needed({ missing: ['3 more verbs'] })).toEqual([]);
    expect(needed({ missing: ['3 more verbs'], coming: true })).toEqual(['el.past']);
  });

  it('is nothing for a point built on no other, or a card of another kind', () => {
    expect(neededPoints(el('grammar-el.past'), [tha])).toEqual([]);
    expect(neededPoints(el('contrast-el-aspect'), [tha])).toEqual([]);
  });
});

describe('pointInLine', () => {
  it('says a point in the middle of a sentence', () => {
    expect(['el.past', 'el.tha', 'ja.te_kudasai', 'pl.accusative', 'th.classifiers'].map(pointInLine)).toEqual(['the simple past', 'θα', 'てください', 'the accusative', 'classifiers']);
  });

  it('is said of every point another is built on without a capital in it', () => {
    for (const need of new Set(GRAMMAR_POINTS.flatMap((p) => p.needs))) expect(pointInLine(need), need).not.toMatch(/^[A-Z]|[()]/);
  });
});

describe('wordsToCome', () => {
  const note = (id: string, deck = 'Polish', tags: string[] = []): Note => ({ id, deck, model: 'Omnilanguage', tags, fields: { Entry: id } });
  const card = (noteId: string, over: Partial<Card> = {}) => ({ noteId, suspended: false, retired: false, ...over });

  it("is the deck's words that can come up, known or not", () => {
    const notes = [note('kawa'), note('woda'), note('stopped'), note('retired'), note('thai', 'Thai'), note('drill', 'Polish::Skills', ['skill'])];
    const cards = [card('kawa'), card('woda', { suspended: true }), card('woda'), card('stopped', { suspended: true }), card('retired', { retired: true }), card('thai'), card('drill')];
    const words = wordsToCome(notes, cards, (n) => ({ id: n.id, text: n.id }) as never);
    expect(words('Polish').map((w) => w.id)).toEqual(['kawa', 'woda']);
    expect(words('Thai').map((w) => w.id)).toEqual(['thai']);
  });
});
