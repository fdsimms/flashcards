import { describe, expect, it } from 'vitest';
import { DRILL_STEPS } from '../../src/tools/skills';
import { heldForGrammar, heldForLessons, heldForTables } from '../../src/tools/tableHolds';
import { SKILL_DRILL_TAG, SKILL_TAG } from '../../src/core/skillTag';
import type { Card, Note } from '../../src/core/types';

const now = new Date(2026, 10, 11, 12);
const past = (stem: string) => [`past · ja (m): ${stem}łem`, `past · ja (f): ${stem}łam`, `past · on: ${stem}ł`, `past · ona: ${stem}ła`, `past · oni: ${stem}li`, `past · one: ${stem}ły`].join('<br>');
const present = (stem: string) => ['ja', 'ty', 'on', 'my', 'wy', 'oni'].map((p) => `present · ${p}: ${stem}${p}`).join('<br>');
const word = (id: string): Note => ({ id, type: 'Omnilanguage', deck: 'Polski', tags: [], fields: { Entry: id, Forms: `${past(id)}<br>${present(id)}`, VerbClass: '-ać' } } as unknown as Note);
const drill = (stepId: string): Note => {
  expect(DRILL_STEPS.some((s) => s.id === stepId), stepId).toBe(true);
  return { id: stepId, type: 'Basic', deck: 'Polski::Skills', tags: [SKILL_TAG, `${SKILL_DRILL_TAG}${stepId}`, `${SKILL_TAG}::lang::${stepId.replace(/^(grammar|tense)-/, "").slice(0, 2)}`], fields: {} } as unknown as Note;
};
const card = (noteId: string, state = 2, days = 1): Card => ({ id: `c-${noteId}`, noteId, kind: 'forward', sched: { state, scheduledDays: days, due: new Date(2026, 10, 10, 12).toISOString() } } as unknown as Card);
const notes = new Map([word('grać'), word('pytać'), drill('tense-pl-present'), drill('tense-pl-past')].map((n) => [n.id, n]));
const cards = [card('grać'), card('pytać'), card('tense-pl-present'), card('tense-pl-past')];

describe('one new table a day', () => {
  it('lets one table through and holds the other', () => {
    expect(heldForTables(cards, notes, { done: [] }, now, 4).size).toBe(1);
  });

  it('holds every waiting card once today\'s table is used, until the next study day', () => {
    const state = { done: [], day: '2026-11-11' };
    expect(heldForTables(cards, notes, state, now, 4).size).toBe(2);
    expect(heldForTables(cards, notes, state, new Date(2026, 10, 12, 12), 4).size).toBe(1);
  });

  it('holds nothing for practiced tables, or with too few studied verbs', () => {
    expect(heldForTables(cards, notes, { done: ['pl|present', 'pl|past'] }, now, 4).size).toBe(0);
    const unstudied = [card('grać'), card('pytać', 0), card('tense-pl-present'), card('tense-pl-past')];
    expect(heldForTables(unstudied, notes, { done: [], day: '2026-11-11' }, now, 4).size).toBe(0);
  });
});

describe('a grammar card started too early', () => {
  const points = new Map([drill('grammar-el.past'), drill('grammar-el.tha')].map((n) => [n.id, n]));
  const tha = 'c-grammar-el.tha';

  it('is held until what it is built on is known well', () => {
    expect([...heldForGrammar([card('grammar-el.past'), card('grammar-el.tha')], points)]).toEqual([tha]);
    expect(heldForGrammar([card('grammar-el.past', 2, 8), card('grammar-el.tha')], points).size).toBe(0);
  });

  it('is left alone once it is known well itself, or before it starts', () => {
    expect(heldForGrammar([card('grammar-el.past'), card('grammar-el.tha', 2, 8)], points).size).toBe(0);
    expect(heldForGrammar([card('grammar-el.past'), card('grammar-el.tha', 0, 0)], points).size).toBe(0);
  });

  it('is held whether or not the tables have been read', () => {
    expect([...heldForLessons([card('grammar-el.past'), card('grammar-el.tha')], points, undefined, now, 4)]).toEqual([tha]);
  });
});
