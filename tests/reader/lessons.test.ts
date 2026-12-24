import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AudioLesson } from '../../src/reader/api';
import { anyMaking, atEnd, clock, hasPlace, lessonDate, lessonDetail, lessonLength, lessonsOffered, parseNarrator, particleOf, progressOf, reviewDetail, reviewMinutes, reviewSource, scrubTo, skipTo, stageSteps } from '../../src/reader/lessons';

const lesson = (over: Partial<AudioLesson> = {}): AudioLesson => ({
  id: 1, language: 'fr', scene: 'a café', title: 'At the café', state: 'ready', error: '',
  duration_ms: 252_000, created_at: '2026-11-15T12:00:00',
  phrases: [{ text: 'Un café.', english: 'A coffee.' }, { text: 'Merci.', english: 'Thanks.' }],
  dialogue: [], ...over,
});

describe('lessonsOffered', () => {
  it('is every language but English', () => {
    for (const code of ['fr', 'th', 'es', 'de', 'ru', 'el', 'pl', 'nb', 'ja'] as const) expect(lessonsOffered(code)).toBe(true);
    expect(lessonsOffered('en')).toBe(false);
  });
});

describe('anyMaking', () => {
  it('is true while one is being made, and only then', () => {
    expect(anyMaking([lesson(), lesson({ state: 'making' })])).toBe(true);
    expect(anyMaking([lesson(), lesson({ state: 'failed' })])).toBe(false);
    expect(anyMaking([])).toBe(false);
  });
});

describe('clock', () => {
  it('shows minutes and seconds', () => {
    expect(clock(86.9)).toBe('1:26');
    expect(clock(252)).toBe('4:12');
    expect(clock(5)).toBe('0:05');
  });
  it('shows 0:00 for nothing, a negative or a missing length', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(-3)).toBe('0:00');
    expect(clock(NaN)).toBe('0:00');
  });
});

describe('skipTo', () => {
  it('moves by the amount within the lesson', () => {
    expect(skipTo(60, 15, 250)).toBe(75);
    expect(skipTo(60, -15, 250)).toBe(45);
  });
  it('stops at the start and the end', () => {
    expect(skipTo(5, -15, 250)).toBe(0);
    expect(skipTo(245, 15, 250)).toBe(250);
  });
  it('has no end while the length is unknown', () => {
    expect(skipTo(10, 15, 0)).toBe(25);
  });
});

describe('atEnd', () => {
  it('is true within half a second of the end, and never before the length is known', () => {
    expect(atEnd(249.8, 250)).toBe(true);
    expect(atEnd(100, 250)).toBe(false);
    expect(atEnd(0, 0)).toBe(false);
  });
});

describe('hasPlace', () => {
  it("is false for a recording that hasn't started, so the place it was left at stays", () => {
    expect(hasPlace({ kind: 'lesson', seconds: 0 })).toBe(false);
    expect(hasPlace({ kind: 'episode', seconds: 0 })).toBe(false);
    expect(hasPlace({ kind: 'episode', seconds: 0.4 })).toBe(true);
    expect(hasPlace({ kind: 'text' })).toBe(true);
  });
});

describe('lessonDetail', () => {
    it('says how long a ready lesson is and when it was made, each on its own line', () => {
    expect(lessonDetail(lesson({ created_at: '2026-11-15T12:00:00' }))).toBe('4 min\nNov 15');
  });
  it('gives the length and the date on their own, for a row that shows them apart', () => {
    expect(lessonLength(lesson())).toBe('4 min');
    expect(lessonDate(lesson())).toBe('Nov 15');
    expect(lessonDate(lesson({ created_at: '' }))).toBe('');
  });
  it('counts a short lesson as a minute', () => {
    expect(lessonDetail(lesson({ duration_ms: 20_000, created_at: '' }))).toBe('1 min');
  });
  it('says what a lesson being made is doing', () => {
    expect(lessonDetail(lesson({ state: 'making', stage: 'recording' }))).toBe('Recording the voices.');
    expect(lessonDetail(lesson({ state: 'making' }))).toBe('Writing the phrases.');
  });
  it('gives a failed lesson its reason, or says to try again', () => {
    expect(lessonDetail(lesson({ state: 'failed', error: "Azure couldn't speak the lesson. Azure answered 429." }))).toContain('Azure answered 429');
    expect(lessonDetail(lesson({ state: 'failed', error: '' }))).toBe("Couldn't make this lesson. Try again.");
  });
});

describe('stageSteps', () => {
  it('marks the steps before the stage done, the stage now and the rest to come', () => {
    expect(stageSteps('recording').map((s) => s.status)).toEqual(['done', 'now', 'todo']);
    expect(stageSteps('joining').map((s) => s.status)).toEqual(['done', 'done', 'now']);
  });
  it('starts at the first step when the stage is missing', () => {
    expect(stageSteps(undefined).map((s) => s.status)).toEqual(['now', 'todo', 'todo']);
  });
});

describe('parseNarrator', () => {
  // The same names the server's narrator check is tested with (server/reader/tests/test_lesson_service.py).
  const voices = JSON.parse(readFileSync(join(__dirname, '..', '..', 'server', 'speech', 'tests', 'voice-names.json'), 'utf8')) as
    { narrators: string[]; other_voices: string[]; not_voices: string[] };
  it('agrees with the server on every listed voice name', () => {
    for (const v of voices.narrators) expect(parseNarrator(v)).toBe(v);
    for (const v of [...voices.other_voices, ...voices.not_voices]) expect(parseNarrator(v)).toBe('');
  });
  it('keeps an English voice', () => {
    expect(parseNarrator('en-GB-RyanNeural')).toBe('en-GB-RyanNeural');
    expect(parseNarrator(' en-US-AvaMultilingualNeural ')).toBe('en-US-AvaMultilingualNeural');
    expect(parseNarrator('en-au-cyanspark:DragonHDOmniLatestNeural')).toBe('en-au-cyanspark:DragonHDOmniLatestNeural');
  });
  it('is empty, meaning the server\'s own, for nothing or anything else', () => {
    expect(parseNarrator(null)).toBe('');
    expect(parseNarrator('')).toBe('');
    expect(parseNarrator('fr-FR-HenriNeural')).toBe('');
    expect(parseNarrator('Guy')).toBe('');
  });
});

describe('particleOf', () => {
  it('ends with kha for feminine forms and khrap otherwise, until one is chosen too', () => {
    expect(particleOf('feminine')).toBe('kha');
    expect(particleOf('masculine')).toBe('khrap');
    expect(particleOf(null)).toBe('khrap');
  });
});

describe('review', () => {
  it('says how many phrases from how many lessons', () => {
    expect(reviewDetail({ phrases: 9, lessons: [{ title: 'A', count: 4 }, { title: 'B', count: 3 }, { title: 'C', count: 2 }] }))
      .toBe('9 phrases from 3 earlier lessons: the ones you asked to hear again or answered slowly.');
    expect(reviewDetail({ phrases: 3, lessons: [{ title: 'A', count: 3 }] }))
            .toBe('3 phrases from an earlier lesson: the ones you asked to hear again or answered slowly.');
    expect(reviewSource({ phrases: 9, lessons: [{ title: 'A', count: 4 }, { title: 'B', count: 3 }, { title: 'C', count: 2 }] })).toBe('9 phrases from 3 earlier lessons');
  });

  it('reckons a few minutes for a review, never none', () => {
    expect(reviewMinutes(12)).toBe(3);
    expect(reviewMinutes(1)).toBe(1);
  });
});

describe('progressOf', () => {
  it('is how far in, kept between 0 and 1', () => {
    expect(progressOf(30, 120)).toBe(0.25);
    expect(progressOf(130, 120)).toBe(1);
    expect(progressOf(-5, 120)).toBe(0);
  });
  it('is 0 while the length is unknown', () => {
    expect(progressOf(30, 0)).toBe(0);
  });
});

describe('scrubTo', () => {
  it('maps a finger position on the line to a position in the lesson', () => {
    expect(scrubTo(50, 200, 120)).toBe(30);
    expect(scrubTo(0, 200, 120)).toBe(0);
  });
  it('stays inside the lesson when the finger leaves either end of the line', () => {
    expect(scrubTo(-40, 200, 120)).toBe(0);
    expect(scrubTo(500, 200, 120)).toBe(120);
  });
  it('is 0 before the line has a width or the lesson a length', () => {
    expect(scrubTo(50, 0, 120)).toBe(0);
    expect(scrubTo(50, 200, 0)).toBe(0);
  });
});
