import { afterEach, describe, expect, it } from 'vitest';
import type { Card, Note } from '../../src/core/types';
import { courseWordsIn } from '../../src/tools/courses';
import { firstWords, firstWordsSteps } from '../../src/tools/firstWords';
import { setSpeakerForms } from '../../src/tools/frames';
import { slotWordsWanted } from '../../src/tools/slotWords';
import { omniNote } from '../support/fixtures';

const THAI = '👅 Languages::🐘 ภาษาไทย';
const word = (id: string, tags: string[]): Note => ({ ...omniNote({ Entry: `คำ${id}`, Meaning: `word ${id}` }), id, deck: THAI, tags: [...tags, 'en::count'] });
const skill = (id: string, step: string): Note => ({ ...omniNote({ Entry: step, Meaning: '' }), id, deck: `${THAI}::Skills`, tags: ['skill', `skill::drill::${step}`, 'skill::lang::th'] });
const card = (noteId: string, state = 0, suspended = false): Card => ({ id: `c-${noteId}`, noteId, suspended, retired: false, sched: { state, scheduledDays: 0, due: '2026-11-11T12:00' } }) as unknown as Card;

const notes = [skill('f', 'frames-th-where-is'), word('p1', ['cat::place']), word('p2', ['cat::place']), word('x', [])];
const cards = [card('f', 0, true), card('p1'), card('p2'), card('x')];

afterEach(() => setSpeakerForms(null));

describe('firstWords', () => {
  it('has the words of both, as each works them out', () => {
    expect(firstWords(notes, cards)).toEqual({ slotWords: slotWordsWanted(notes, cards), courseWords: courseWordsIn(notes, cards) });
    expect([...firstWords(notes, cards).slotWords].sort()).toEqual(['p1', 'p2']);
  });

  it('keeps its answer while nothing it reads changes', () => {
    const first = firstWords(notes, cards);
    // The cards read again, one of them put off.
    const again = cards.map((c) => ({ ...c, sched: { ...c.sched, due: '2026-11-12T12:00' } }));
    expect(firstWords([...notes], again)).toBe(first);
  });

  it('works it out again when a card, a note or the frames change', () => {
    const first = firstWords(notes, cards);
    const started = cards.map((c) => (c.noteId === 'p1' ? card('p1', 2) : c));
    expect([...firstWords(notes, started).slotWords]).toEqual(['p2']);
    const suspended = cards.map((c) => (c.noteId === 'p2' ? card('p2', 0, true) : c));
    expect([...firstWords(notes, suspended).slotWords]).toEqual(['p1']);
    expect(firstWords(notes.map((n) => (n.id === 'p1' ? word('p1', []) : n)), cards).slotWords).toEqual(new Set(['p2']));
    const before = firstWords(notes, cards);
    expect(before).toEqual(first);
    setSpeakerForms('masculine');
    expect(firstWords(notes, cards)).not.toBe(before);
  });

  it("doesn't keep an answer the frames changed under", () => {
    setSpeakerForms('feminine');
    const other = [...notes, word('p3', ['cat::place'])];
    const at = [...cards, card('p3')];
    const steps = firstWordsSteps(other, at);
    steps.next();
    setSpeakerForms('masculine');
    let step = steps.next();
    while (!step.done) step = steps.next();
    expect(firstWords(other, at)).not.toBe(step.value);
    expect(firstWords(other, at)).toEqual(step.value);
  });
});
