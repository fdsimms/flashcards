import { describe, expect, it } from 'vitest';
import type { Card, SchedState } from '../../src/core/types';
import { adoption, adoptionLine, creditFor, handedOffSubjects, isHandedOff, leftOutIds, withoutHandedOff } from '../../src/wanikani/handoff';

const NOW = new Date(2026, 11, 1, 12);

function sched(reps: number): SchedState {
  return { due: '2026-12-02T12:00', stability: 1, difficulty: 5, elapsedDays: 0, scheduledDays: 1, learningSteps: 0, reps, lapses: 0, state: reps ? 2 : 0, lastReview: reps ? '2026-12-01T12:00' : null };
}
const card = (noteId: string, kind: Card['kind'], reps: number) => ({ noteId, kind, sched: sched(reps) });

describe('which words are handed off', () => {
  const notes = [
    { id: 'a', tags: ['wanikani', 'wanikani::10'] },
    { id: 'b', tags: ['wanikani', 'wanikani::20'] },
    { id: 'c', tags: ['other'] },
  ];

  it("is a word whose note's front card has been studied, not one whose note only exists", () => {
    const cards = [card('a', 'forward', 1), card('b', 'forward', 0), card('b', 'reverse', 5), card('c', 'forward', 3)];
    expect([...handedOffSubjects(notes, cards)]).toEqual([10]);
  });

  it('leaves out radicals past Guru, and handed-off words, and keeps kanji and the rest', () => {
    const handed = new Set([10]);
    const items = [
      { subjectId: 1, subjectType: 'radical' as const, passedAt: '2026-11-01T00:00:00Z' },
      { subjectId: 2, subjectType: 'radical' as const, passedAt: null },
      { subjectId: 3, subjectType: 'kanji' as const, passedAt: '2026-11-01T00:00:00Z' },
      { subjectId: 10, subjectType: 'vocabulary' as const, passedAt: '2026-11-01T00:00:00Z' },
      { subjectId: 20, subjectType: 'vocabulary' as const, passedAt: '2026-11-01T00:00:00Z' },
    ];
    expect(withoutHandedOff(items, handed).map((a) => a.subjectId)).toEqual([2, 3, 20]);
    expect(isHandedOff(items[0], new Set())).toBe(true);
  });
});

describe("the WaniKani review an answer in Franki sends", () => {
  const note = { tags: ['wanikani', 'wanikani::10'] };
  const up = [{ id: 500, subjectId: 10, srsStage: 6 }];

  it('sends a correct review while the word is up, for Hard or better', () => {
    expect(creditFor(note, 2, up, new Set(), NOW)).toEqual({
      kind: 'review', assignmentId: 500, subjectId: 10, srsStage: 6, wrongMeaning: 0, wrongReading: 0, at: NOW.toISOString(),
    });
    expect(creditFor(note, 4, up, new Set(), NOW)?.assignmentId).toBe(500);
  });

  it("sends nothing on Again, when the review isn't up, when one is already waiting, or for another note", () => {
    expect(creditFor(note, 1, up, new Set(), NOW)).toBeUndefined();
    expect(creditFor(note, 3, [], new Set(), NOW)).toBeUndefined();
    expect(creditFor(note, 3, up, new Set([500]), NOW)).toBeUndefined();
    expect(creditFor({ tags: ['skill::words'] }, 3, up, new Set(), NOW)).toBeUndefined();
  });
});

describe('adopting a note the owner already has', () => {
  const given = { KanaReading: 'よっか、よんにち', Pronunciation: '/jokka/', Audio: '[sound:wanikani-1-1.mp3]' };
  const four = {
    fields: { Entry: '四日', Meaning: 'fourth of the month', KanaReading: '', Pronunciation: '/jonɲitɕi/', Audio: '[sound:franki-tts-158692bbb68bbc97.mp3]' },
    tags: ['skill::words'],
  };

  it("takes WaniKani's reading, the IPA written from it and its recording, and tags it, changing nothing else", () => {
    const a = adoption(four, given, 1);
    expect(a.fields).toEqual({ ...four.fields, KanaReading: 'よっか、よんにち', Pronunciation: '/jokka/', Audio: '[sound:wanikani-1-1.mp3]' });
    expect(a.tags).toEqual(['skill::words', 'wanikani', 'wanikani::1']);
    expect(a.changes).toEqual({ reading: 'よっか', ipa: '/jokka/', recording: true });
    expect(adoptionLine('四日', 'Skills', a.changes)).toBe(
      "You already have 四日 in Skills. Saving links that note to WaniKani and gives it WaniKani's reading よっか, IPA /jokka/ and WaniKani's recording, instead of adding a new one.",
    );
  });

  it("keeps a reading WaniKani accepts, the IPA of a reading that isn't WaniKani's main one, and a recording the owner added", () => {
    const mine = { fields: { ...four.fields, KanaReading: 'よんにち', Pronunciation: '/jonɲitɕi/', Audio: '[sound:my-voice.mp3]' }, tags: [] };
    const a = adoption(mine, given, 1);
    expect(a.fields).toEqual(mine.fields);
    expect(a.changes).toEqual({});
    expect(adoptionLine('四日', 'Skills', a.changes)).toBe('You already have 四日 in Skills. Saving links that note to WaniKani, instead of adding a new one.');
  });

  it('fixes only the IPA when the reading is right and the IPA was guessed from another', () => {
    const halfFixed = { fields: { ...four.fields, KanaReading: 'よっか' }, tags: [] };
    expect(adoption(halfFixed, given, 1).changes).toEqual({ ipa: '/jokka/', recording: true });
  });

  it("doesn't add a field the note doesn't have", () => {
    const bare = { fields: { Entry: '四日', Meaning: 'fourth' }, tags: [] };
    expect(adoption(bare, given, 1).fields).toEqual(bare.fields);
  });
});

describe('the items left out of dundundun\'s count', () => {
  it('is every handed-off word and whatever the reviews list drops, once each, in order', () => {
    const reviews = [{ subjectId: 5 }, { subjectId: 3 }, { subjectId: 9 }, { subjectId: 7 }];
    const kept = [{ subjectId: 5 }, { subjectId: 7 }];
    expect(leftOutIds(new Set([9, 1]), reviews, kept)).toEqual([1, 3, 9]);
  });
  it('is empty when nothing is handed off or dropped', () => {
    expect(leftOutIds(new Set(), [{ subjectId: 1 }], [{ subjectId: 1 }])).toEqual([]);
  });
});
