import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { answerWord, currentWord, dropWord, isRoundDone, partialRecord, roundRecord, roundStrip, startRound } from '../../src/core/cramRound';

describe('a cram round', () => {
  it('asks the words missed last time first, then the rest shuffled', () => {
    const r = startRound(['a', 'b', 'c', 'd'], new Set(['c']), () => 0);
    expect(r.queue[0]).toBe('c');
    expect([...r.queue].sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('brings a missed word back a few words later, and ends once every word is got', () => {
    let r = startRound(['a', 'b', 'c', 'd', 'e'], new Set(), () => 0.999);
    expect(r.queue).toEqual(['a', 'b', 'c', 'd', 'e']);
    r = answerWord(r, false);
    expect(r.queue).toEqual(['b', 'c', 'd', 'a', 'e']);
    expect(r.missed).toEqual(['a']);
    r = answerWord(answerWord(answerWord(r, true), true), true);
    expect(currentWord(r)).toBe('a');
    r = answerWord(r, false);
    expect(r.missed).toEqual(['a']);
    expect(r.queue).toEqual(['e', 'a']);
    r = answerWord(answerWord(r, true), true);
    expect(isRoundDone(r)).toBe(true);
    expect(roundRecord(r, new Date(2026, 10, 18, 9))).toEqual({ finishedAt: new Date(2026, 10, 18, 9).toISOString(), noteIds: ['a', 'b', 'c', 'd', 'e'], missed: ['a'] });
  });

  it('drops a deleted word', () => {
    const r = startRound(['a', 'b'], new Set(), () => 0.999);
    const dropped = dropWord(answerWord(r, false), 'a');
    expect(dropped).toEqual({ queue: ['b'], noteIds: ['b'], missed: [] });
    expect(answerWord({ queue: [], noteIds: [], missed: [] }, true).queue).toEqual([]);
  });

  it('keeps the order it asks in, so the progress strip fills from the left', () => {
    const r = startRound(['a', 'b', 'c'], new Set(['c']), () => 0.999);
    expect(r.noteIds).toEqual(r.queue);
    expect(roundStrip(r)).toEqual({ results: [undefined, undefined, undefined], at: 0 });
    // c missed (it comes back later), a got, b showing.
    const after = answerWord(answerWord(r, false), true);
    expect(roundStrip(after)).toEqual({ results: [false, true, undefined], at: 2 });
    // c again: already red, so a miss coming back doesn't turn it green.
    const back = answerWord(after, true);
    expect(roundStrip(back)).toEqual({ results: [false, true, true], at: 0 });
    expect(roundStrip(answerWord(back, true))).toEqual({ results: [false, true, true], at: undefined });
  });

  it('imports nothing that answers, schedules or writes cards', () => {
    // A round is practice: its Missed it and Got it never reach FSRS (CLAUDE.md, "Nothing feeds FSRS but the answer button pressed").
    for (const file of ['src/core/cramRound.ts', 'src/ui/cram/CramRound.tsx']) {
      // A type (the repo's) is no way to write anything, so `import type` lines don't count.
      const code = readFileSync(join(__dirname, '..', '..', file), 'utf8').split('\n').filter((l) => !l.startsWith('import type'));
      expect(code.join('\n'), file).not.toMatch(/from '[^']*(core\/scheduler|core\/session|core\/writeQueue|anki\/[a-zA-Z/]+)'/);
    }
  });
});

describe('a round stopped partway', () => {
  const NOW = new Date(2026, 11, 3, 12);
  it('keeps what was answered, and nothing when nothing was', () => {
    const round = startRound(['a', 'b', 'c', 'd'], new Set(), () => 0.99);
    expect(partialRecord(round, NOW)).toBeUndefined();
    // a got, b missed (put back), c not reached.
    const after = answerWord(answerWord(round, true), false);
    expect(partialRecord(after, NOW)).toEqual({ finishedAt: NOW.toISOString(), noteIds: ['a', 'b'], missed: ['b'], partial: true });
  });
});

