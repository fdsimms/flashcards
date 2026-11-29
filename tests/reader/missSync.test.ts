import { describe, expect, it } from 'vitest';
import { missRecords } from '../../src/reader/missSync';
import { allSent, answersToSend, sentThroughAfter } from '../../src/reader/rotation';
import type { ReviewLogEntry } from '../../src/core/types';

const review = (cardId: string, at: string, miss?: string): ReviewLogEntry => ({ cardId, rating: 1, reviewedAt: at, state: 2, due: at, stability: 1, difficulty: 1, ...(miss ? { miss } : {}) });

describe("the phone's misses for the server", () => {
  it('takes each reason given on Again and each Forms practice miss in a known language, oldest first', () => {
    const records = missRecords({
      reviews: [review('a', '2026-11-25T10:00:00.000Z', 'ending'), review('a', '2026-11-24T10:00:00.000Z'), review('x', '2026-11-24T11:00:00.000Z', 'gender'), review('b', '2026-11-23T10:00:00.000Z', 'sense:2')],
      practice: [
        { noteId: 'n', key: 'field:Gender', correct: false, practicedAt: '2026-11-24T09:00:00.000Z' },
        { noteId: 'n', key: 'gen.pl', correct: true, practicedAt: '2026-11-24T09:01:00.000Z' },
        { noteId: 'n', key: 'gen.pl', correct: false, practicedAt: '2026-11-24T09:02:00.000Z' },
      ],
      languageOfCard: (id) => (id === 'x' ? undefined : 'pl'),
      languageOfNote: () => 'pl',
    });
    expect(records.map((r) => [r.source, r.reason, r.answeredAt.slice(8, 10)])).toEqual([
      ['card', 'sense:2', '23'], ['forms', 'gender', '24'], ['forms', 'endings', '24'], ['card', 'ending', '25'],
    ]);
    // A key of its own each, so one sent twice is kept once.
    expect(new Set(records.map((r) => r.key)).size).toBe(records.length);
    // Sent as grammar answers are: from the last one the server has.
    expect(answersToSend(records, records[1].answeredAt).map((r) => r.reason)).toEqual(['gender', 'endings', 'ending']);
    expect(sentThroughAfter(records, null)).toBe('2026-11-25T10:00:00.000Z');
    expect(allSent(records, '2026-11-25T10:00:00.000Z')).toBe(true);
  });
});
