import { describe, expect, it } from 'vitest';
import type { Card, Note } from '../../src/core/types';
import { COURSES } from '../../src/tools/courses';
import { fillersFor, frameSaying } from '../../src/tools/frames';
import { framesOfPoint } from '../../src/tools/grammarCards';
import { fillerOf } from '../../src/tools/skills';
import { slotWordsWanted } from '../../src/tools/slotWords';
import { omniNote } from '../support/fixtures';

const THAI = '👅 Languages::🐘 ภาษาไทย';

const word = (id: string, tags: string[], deck = THAI, meaning = `word ${id}`): Note => ({ ...omniNote({ Entry: `คำ${id}`, Meaning: meaning }), id, deck, tags: [...tags, 'en::count'] });
const skill = (id: string, step: string): Note => ({ ...omniNote({ Entry: step, Meaning: '' }), id, deck: `${THAI}::Skills`, tags: ['skill', `skill::drill::${step}`, 'skill::lang::th'] });
const card = (noteId: string, over: { state?: number; scheduledDays?: number; suspended?: boolean } = {}): Card =>
  ({ id: `c-${noteId}`, noteId, suspended: over.suspended ?? false, retired: false, sched: { state: over.state ?? 0, scheduledDays: over.scheduledDays ?? 0 } }) as unknown as Card;
const settled = (noteId: string) => card(noteId, { state: 2, scheduledDays: 30 });

describe('slotWordsWanted', () => {
  it('picks the new words a waiting frames card could use, and nothing else', () => {
    const notes = [
      skill('f', 'frames-th-where-is'),
      word('p1', ['cat::place']), word('p2', ['cat::thing']), word('known', ['cat::place']),
      word('feel', ['cat::feeling']), word('none', []),
      word('away', ['cat::place'], '👅 Languages::💈 Polski'),
      word('paused', ['cat::place']),
    ];
    const cards = [
      card('f', { suspended: true }),
      card('p1'), card('p2'), settled('known'), card('feel'), card('none'), card('away'),
      card('paused', { suspended: true }),
    ];
    expect([...slotWordsWanted(notes, cards)].sort()).toEqual(['p1', 'p2']);
  });

  it('picks none for a frame said with names of its own', () => {
    const notes = [skill('f', 'frames-th-my-name-is'), word('p1', ['cat::person'])];
    expect(slotWordsWanted(notes, [card('f', { suspended: true }), card('p1')]).size).toBe(0);
  });

  it('leaves out a word already started, whose reverse card is still new', () => {
    const notes = [skill('f', 'frames-th-where-is'), word('met', ['cat::place']), word('p1', ['cat::place'])];
    const cards = [card('f', { suspended: true }), card('met', { state: 1 }), card('met'), card('p1')];
    expect([...slotWordsWanted(notes, cards)]).toEqual(['p1']);
  });

  it('stops once the card has the words it waits for', () => {
    const known = ['k1', 'k2', 'k3', 'k4', 'k5'];
    const notes = [skill('f', 'frames-th-where-is'), ...known.map((id) => word(id, ['cat::place'])), word('p1', ['cat::place'])];
    const cards = [card('f', { suspended: true }), ...known.map(settled), card('p1')];
    expect(slotWordsWanted(notes, cards).size).toBe(0);
  });

  it('reads a grammar card\'s slots from its point\'s plain frames', () => {
    const [frame] = framesOfPoint('th', 'th.must', false);
    const kind = frameSaying('th', frame)!.slot[0];
    const notes = [skill('g', 'grammar-th.must'), word('w', [`cat::${kind}`], THAI, 'to eat')];
    expect([...slotWordsWanted(notes, [card('g', { suspended: true }), card('w')])]).toEqual(['w']);
  });

  it('picks the words a grammar point is said with, and no more for its gaps once they have enough', () => {
    const said = (id: string, entry: string): Note => ({ ...omniNote({ Entry: entry, Meaning: id }), id, deck: THAI, tags: ['cat::none'] });
    const things = ['k1', 'k2', 'k3', 'k4'];
    const notes = [skill('g', 'grammar-th.location'), said('in', 'ใน'), said('on', 'บน'), said('under', 'ใต้'), said('other', 'ถ้า'), ...things.map((id) => word(id, ['cat::thing'])), word('p1', ['cat::thing'])];
    const cards = [card('g', { suspended: true }), card('in'), settled('on'), card('under', { state: 1 }), card('other'), card('p1')];
    expect([...slotWordsWanted(notes, [...cards, ...things.map(settled)])]).toEqual(['in']);
    expect([...slotWordsWanted(notes, cards)].sort()).toEqual(['in', 'p1']);
  });

  it("asks for one unit's words at a time in a language with a course, the earliest that has some to learn", () => {
    const skillAt = (id: string, step: string): Note => skill(id, step);
    // Each unit's first frame that takes a word of the deck's, as `word` tags one: not a name of its own, or only a country.
    const takes = (f: string) => { const s = frameSaying('th', f)!; return !s.pattern.names && fillersFor([fillerOf(word('x', [`cat::${s.slot[0]}`]), 'th')!], s).length > 0; };
    const byUnit = COURSES.th!.map((u) => (u.frames ?? []).find(takes)).flatMap((f, i) => (f ? [{ i, f }] : []));
    const slot = (f: string) => frameSaying('th', f)!.slot;
    const early = byUnit[0];
    const late = byUnit.find(({ f }) => slot(f).every((k) => !slot(early.f).includes(k)))!;
    const notes = [skillAt('early', `frames-th-${early.f}`), skillAt('late', `frames-th-${late.f}`), word('e', [`cat::${slot(early.f)[0]}`]), word('l', [`cat::${slot(late.f)[0]}`])];
    const waiting = [card('early', { suspended: true }), card('late', { suspended: true })];
    expect([...slotWordsWanted(notes, [...waiting, card('e'), card('l')])]).toEqual(['e']);
    // The deck has none of the earlier unit's left to learn, so the later one's come.
    expect([...slotWordsWanted(notes, [...waiting, settled('e'), card('l')])]).toEqual(['l']);
  });

  it('is empty with no frames or grammar cards', () => {
    expect(slotWordsWanted([word('p1', ['cat::place'])], [card('p1')]).size).toBe(0);
  });
});
