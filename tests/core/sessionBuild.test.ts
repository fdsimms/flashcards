import { describe, expect, it } from 'vitest';
import { DEFAULT_COLLECTION_SETTINGS } from '../../src/core/config';
import { queueInput, treeQueue } from '../../src/core/deckTree';
import { sessionBuildSteps, type SessionBuildInput } from '../../src/core/sessionBuild';
import { atOnce } from '../../src/core/slices';
import { SKILL_DRILL_TAG, SKILL_TAG } from '../../src/core/skillTag';
import type { Card, Note } from '../../src/core/types';
import { drillRules } from '../../src/tools/drillOrder';
import { heldForLessons } from '../../src/tools/tableHolds';
import { verbNote, wordCard } from '../support/verbs';

const now = new Date(2026, 10, 11, 12);
const verbs = [
  verbNote('pl', 'pytać', { present: 'pytam pytasz pyta pytamy pytacie pytają', past: 'pytałem pytałam pytał pytała pytali pytały' }, 'Polski'),
  verbNote('pl', 'szukać', { present: 'szukam szukasz szuka szukamy szukacie szukają', past: 'szukałem szukałam szukał szukała szukali szukały' }, 'Polski'),
];
const drill = (step: string): Note => ({ id: step, model: 'Basic', deck: 'Polski::Skills', tags: [SKILL_TAG, `${SKILL_DRILL_TAG}${step}`, `${SKILL_TAG}::lang::pl`], fields: { Front: step, Back: '' } });
const notes = new Map([...verbs, drill('tense-pl-present'), drill('tense-pl-past')].map((n) => [n.id, n]));
const cards: Card[] = [wordCard('pytać', 2, 30), wordCard('szukać', 2, 30), wordCard('tense-pl-present', 2, 1), wordCard('tense-pl-past', 2, 1)];
const input: SessionBuildInput = {
  deck: 'Polski', cards, notes, now, params: new Map(), settings: new Map(), collection: { ...DEFAULT_COLLECTION_SETTINGS, dayStartsAtHour: 4 },
  studied: new Map(), startedToday: new Set(), crams: [], vacation: undefined, maintained: () => false, catchUpLimit: undefined, quiet: false, noteTypes: new Map(),
  tables: { done: [], days: {} }, recent: [], practice: [], firstWords: () => ({ slotWords: new Set(), courseWords: new Set() }),
};

describe('sessionBuildSteps', () => {
  it('leaves out what a lesson holds, and gives the queue the deck list counts', () => {
    const lessons = heldForLessons(cards, notes, input.tables, now, 4);
    expect(lessons.held.size).toBe(1);
    const build = atOnce(sessionBuildSteps(input));
    expect([...build.held]).toEqual([...lessons.held]);
    expect(build.picks).toEqual(lessons.picks);
    const listed = treeQueue('Polski', queueInput({
      notes: notes.values(), cards, params: input.params, studied: input.studied, startedToday: input.startedToday, ownLimitsFor: () => undefined,
      drills: drillRules(input.settings, input.params), collection: input.collection, now, held: lessons.held, maintained: () => false, catchUpLimit: undefined, cramNew: undefined,
    }));
    expect(build.queue.order.map((c) => c.id)).toEqual(listed.order.map((c) => c.id));
    expect(build.queue.order.map((c) => c.id)).toContain('c-tense-pl-past');
    expect([build.heldToday, build.quietToday]).toEqual([0, 0]);
  });

  it('holds nothing for a lesson where the groups practiced were not read', () => {
    expect(atOnce(sessionBuildSteps({ ...input, tables: undefined })).held.size).toBe(0);
  });

  it('can stop between its parts, and says when the held cards are known', () => {
    const steps = sessionBuildSteps(input, () => { heldAt = stops; });
    let stops = 0, heldAt = -1;
    while (!steps.next().done) stops++;
    expect(heldAt).toBeGreaterThan(0);
    // The lessons a card at a time, and each part of the queue on its own.
    expect(stops - heldAt).toBeGreaterThan(cards.length + 8);
  });
});
