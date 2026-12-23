import { describe, expect, it } from 'vitest';
import type { Card, Note } from '../../src/core/types';
import { frameSaying } from '../../src/tools/frames';
import { framesOfPoint } from '../../src/tools/grammarCards';
import { slotWordsWanted } from '../../src/tools/slotWords';
import { omniNote } from '../support/fixtures';

const THAI = '👅 Languages::🐘 ภาษาไทย';

const word = (id: string, tags: string[], deck = THAI): Note => ({ ...omniNote({ Entry: `คำ${id}`, Meaning: `word ${id}` }), id, deck, tags: [...tags, 'en::count'] });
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
    const notes = [skill('g', 'grammar-th.must'), word('w', [`cat::${kind}`])];
    expect([...slotWordsWanted(notes, [card('g', { suspended: true }), card('w')])]).toEqual(['w']);
  });

  it('is empty with no frames or grammar cards', () => {
    expect(slotWordsWanted([word('p1', ['cat::place'])], [card('p1')]).size).toBe(0);
  });
});
