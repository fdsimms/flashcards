import { describe, expect, it } from 'vitest';
import { DRILL_STEPS } from '../../src/tools/skills';
import { heldForGrammar, heldForLessons, heldForLessonsSteps, heldForTables } from '../../src/tools/tableHolds';
import { SKILL_DRILL_TAG, SKILL_TAG } from '../../src/core/skillTag';
import type { LessonDays } from '../../src/tools/lessonKeys';
import type { Card, Note } from '../../src/core/types';
import { sg } from '../../src/tools/lessonKeys';
import { POLISH } from '../support/nouns';
import { verbNote, wordCard } from '../support/verbs';

const now = new Date(2026, 10, 11, 12);
const verbs = [
  verbNote('pl', 'pytać', { present: 'pytam pytasz pyta pytamy pytacie pytają', past: 'pytałem pytałam pytał pytała pytali pytały' }, 'Polski'),
  verbNote('pl', 'szukać', { present: 'szukam szukasz szuka szukamy szukacie szukają', past: 'szukałem szukałam szukał szukała szukali szukały' }, 'Polski'),
];
const drill = (stepId: string): Note => {
  expect(DRILL_STEPS.some((s) => s.id === stepId), stepId).toBe(true);
  return { id: stepId, type: 'Basic', deck: 'Polski::Skills', tags: [SKILL_TAG, `${SKILL_DRILL_TAG}${stepId}`, `${SKILL_TAG}::lang::${stepId.replace(/^(grammar|tense|case)-/, "").slice(0, 2)}`], fields: {} } as unknown as Note;
};
const card = (noteId: string, state = 2, days = 1, due?: Date) => wordCard(noteId, state, days, due);
const notes = new Map([...verbs, drill('tense-pl-present'), drill('tense-pl-past')].map((n) => [n.id, n]));
const words = [card('pytać', 2, 30), card('szukać', 2, 30)];
const cards = [...words, card('tense-pl-present'), card('tense-pl-past')];
/** The holds with what's been practiced. */
const holds = (done: string[], over: { cards?: Card[]; notes?: Map<string, Note>; days?: LessonDays; at?: Date } = {}) =>
  heldForTables(over.cards ?? cards, over.notes ?? notes, { done, days: over.days ?? {} }, over.at ?? now, 4);

it('is worked out a word and a card at a time, so a tap waits for neither the whole of a tense nor every card', () => {
  // Nothing else practices this, so no other test has left the deck's groups already read (`deckTeaching`).
  const state = { done: ['read-here-first'], days: {} };
  const steps = heldForLessonsSteps(cards, notes, state, now, 4);
  let stops = 0, step = steps.next();
  for (; !step.done; step = steps.next()) stops++;
  expect(step.value).toEqual(heldForLessons(cards, notes, state, now, 4));
  // Two drill cards, each with a tense of two verbs to go through.
  expect(stops).toBeGreaterThanOrEqual(8);
});

describe('one new verb group a day', () => {
  it('lets the card that teaches it through and holds the other', () => {
    const { held, picks } = holds([]);
    expect([...picks]).toEqual(['pl|past|all']);
    expect([...held]).toEqual(['c-tense-pl-present']);
  });

  it("holds every card with nothing to ask once today's lesson is used, until the next study day", () => {
    expect(holds([], { days: { verb: '2026-11-11' } })).toEqual({ held: new Set(['c-tense-pl-present', 'c-tense-pl-past']), picks: new Set() });
    expect(holds([], { days: { verb: '2026-11-11' }, at: new Date(2026, 10, 12, 12) }).held.size).toBe(1);
  });

  it('holds nothing with every group practiced, or too few studied verbs', () => {
    expect(holds(['pl|present|am', 'pl|past|all'])).toEqual({ held: new Set(), picks: new Set() });
    // Practiced before verbs were in groups.
    expect(holds(['pl|present', 'pl|past']).held.size).toBe(0);
    expect(holds([], { cards: [words[0], card('szukać', 0), ...cards.slice(2)], days: { verb: '2026-11-11' } }).held.size).toBe(0);
  });

  it('never holds a card with something to ask, whose next group comes once none is waiting', () => {
    const more = [verbNote('pl', 'gotować', { present: 'gotuję gotujesz gotuje gotujemy gotujecie gotują' }, 'Polski'), ...verbs];
    const at = { notes: new Map([...more, drill('tense-pl-present'), drill('tense-pl-past')].map((n) => [n.id, n])), cards: [card('gotować', 2, 30), ...cards] };
    expect(holds(['pl|present|am'], at)).toEqual({ held: new Set(), picks: new Set(['pl|past|all']) });
    expect(holds(['pl|present|am', 'pl|past|all'], at)).toEqual({ held: new Set(), picks: new Set(['pl|present|uje']) });
    expect(holds(['pl|present|am', 'pl|past|all'], { ...at, days: { verb: '2026-11-11' } })).toEqual({ held: new Set(), picks: new Set() });
  });

  it('teaches with a card already started before a new one', () => {
    expect(holds([], { cards: [...words, card('tense-pl-present'), card('tense-pl-past', 0)] }).picks).toEqual(new Set(['pl|present|am']));
  });
});

describe('a verb lesson and a noun lesson', () => {
  const nouns = Object.values(POLISH).map((n) => ({ ...n, deck: 'Polski' }));
  const both = { notes: new Map([...notes.values(), ...nouns, drill('case-pl-accusative'), drill('case-pl-genitive')].map((n) => [n.id, n])), cards: [...cards, ...nouns.map((n) => card(n.id, 2, 30)), card('case-pl-accusative'), card('case-pl-genitive')] };
  const accusative = `pl|${sg('accusative')}|a`;

  it('each come once a day', () => {
    expect(holds([], both)).toEqual({ held: new Set(['c-tense-pl-present', 'c-case-pl-genitive']), picks: new Set(['pl|past|all', accusative]) });
  });

  it('are put off or used up apart', () => {
    expect([...holds([], { ...both, days: { verb: '2026-11-11' } }).picks]).toEqual([accusative]);
    expect([...holds([], { ...both, days: { noun: '2026-11-11' } }).picks]).toEqual(['pl|past|all']);
    expect(holds([], { ...both, days: { verb: '2026-11-11', noun: '2026-11-11' } }).held.size).toBe(4);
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
    expect([...heldForLessons([card('grammar-el.past'), card('grammar-el.tha')], points, undefined, now, 4).held]).toEqual([tha]);
  });
});
