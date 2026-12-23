import { describe, expect, it } from 'vitest';
import type { Language } from '../../src/reader/api';
import type { Card, Note } from '../../src/core/types';
import { grammarPoint } from '../../src/core/grammar';
import { LESSON_NAMES, lessonStepId, wordsToCome } from '../../src/tools/lessonFirst';
import { DRILL_STEPS } from '../../src/tools/skills';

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
