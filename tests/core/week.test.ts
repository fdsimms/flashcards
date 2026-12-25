import { describe, expect, it } from 'vitest';
import type { Answer } from '../../src/core/stats';
import { activeFocus, cardWeek, focusDrill, formsMisses, keptShare, serverMisses, missThemes, parseWeekFocus, shiftWeek, sourcesText, studyWeekStart, weekKey, weekLanguages, weekRange, withFocus } from '../../src/core/week';

const H = 4;
const MONDAY = new Date(2026, 10, 23, 4);

function answer(cardId: string, at: Date, over: Partial<Answer> = {}): Answer {
  return { cardId, at, rating: 3, kind: 'review', wasNew: false, takenMs: 1000, ...over };
}

describe('the study week', () => {
  it('starts at Monday\'s study day, so the small hours of Monday are still last week', () => {
    expect(studyWeekStart(new Date(2026, 10, 28, 12), H)).toEqual(MONDAY);
    expect(studyWeekStart(new Date(2026, 10, 23, 4), H)).toEqual(MONDAY);
    expect(studyWeekStart(new Date(2026, 10, 23, 3), H)).toEqual(new Date(2026, 10, 16, 4));
    expect(studyWeekStart(new Date(2026, 10, 30, 3, 59), H)).toEqual(MONDAY);
    expect(shiftWeek(MONDAY, -1, H)).toEqual(new Date(2026, 10, 16, 4));
    expect(shiftWeek(MONDAY, 1, H)).toEqual(new Date(2026, 10, 30, 4));
    expect(weekKey(MONDAY)).toBe('2026-11-23');
    expect(weekRange(MONDAY)).toBe('November 23 to 29');
    expect(weekRange(new Date(2026, 10, 30, 4))).toBe('November 30 to December 6');
  });
});

describe("a week's cards", () => {
  const cardIds = new Set(['a', 'b', 'c', 'd', 'n']);

  it('counts a word as learned when its card first reaches a week, and only then', () => {
    const answers = [
      // a: reached a week on Wednesday.
      answer('a', new Date(2026, 10, 25, 9), { lastIntervalDays: 3, intervalDays: 8 }),
      // b: reached a week before, lapsed, and came back this week: not learned again.
      answer('b', new Date(2026, 10, 10, 9), { lastIntervalDays: 3, intervalDays: 9 }),
      answer('b', new Date(2026, 10, 19, 9), { rating: 1, lastIntervalDays: 9, intervalDays: 0, kind: 'review' }),
      answer('b', new Date(2026, 10, 24, 9), { kind: 'relearn', lastIntervalDays: 0, intervalDays: 10 }),
      // c: already past a week when first seen in the history loaded.
      answer('c', new Date(2026, 10, 26, 9), { lastIntervalDays: 12, intervalDays: 30 }),
      // d: still under a week.
      answer('d', new Date(2026, 10, 27, 9), { lastIntervalDays: 2, intervalDays: 5 }),
      // n: new on Tuesday, missed with a reason; and a card in another language.
      answer('n', new Date(2026, 10, 24, 10), { kind: 'learn', wasNew: true, rating: 1, intervalDays: 0, miss: 'ending' }),
      answer('x', new Date(2026, 10, 24, 10), { wasNew: true }),
      // Next week's answer isn't this week's.
      answer('d', new Date(2026, 10, 30, 5), { lastIntervalDays: 5, intervalDays: 12 }),
    ];
    const week = cardWeek({ answers, cardIds, start: MONDAY, dayStartsAtHour: H });
    expect(week.learned).toBe(1);
    expect(week.started).toBe(1);
    expect(week.answers).toBe(5);
    expect(week.reviews).toBe(3);
    expect(week.passed).toBe(3);
    expect(keptShare(week)).toBe(1);
    expect(week.days).toEqual([0, 2, 1, 1, 1, 0, 0]);
    expect(week.takenMs).toBe(5000);
    expect([...week.misses]).toEqual([['ending', 1]]);
  });

  it('counts a missed sense as a meaning, leaves previews out, and has no share with no reviews', () => {
    const answers = [
      answer('a', new Date(2026, 10, 24, 9), { rating: 1, miss: 'sense:2' }),
      answer('a', new Date(2026, 10, 24, 10), { preview: true, rating: 1, miss: 'gender' }),
    ];
    const week = cardWeek({ answers, cardIds, start: MONDAY, dayStartsAtHour: H });
    expect([...week.misses]).toEqual([['meaning', 1]]);
    expect(week.reviews).toBe(1);
    expect(keptShare({ reviews: 0, passed: 0 })).toBeNull();
  });
});

describe("a week's languages and forms practice", () => {
  it('orders the languages by answers, and counts forms misses by gender or ending', () => {
    const end = shiftWeek(MONDAY, 1, H);
    const lang = (id: string) => ({ a: 'pl', b: 'pl', c: 'es' } as Record<string, string>)[id];
    const answers = [answer('a', new Date(2026, 10, 24)), answer('b', new Date(2026, 10, 25)), answer('c', new Date(2026, 10, 25)), answer('c', new Date(2026, 10, 10)), answer('z', new Date(2026, 10, 25))];
    expect(weekLanguages(answers, lang, MONDAY, end)).toEqual([{ language: 'pl', answers: 2 }, { language: 'es', answers: 1 }]);
    const records = [
      { noteId: 'n1', key: 'field:Gender', correct: false, practicedAt: new Date(2026, 10, 24, 9).toISOString() },
      { noteId: 'n1', key: 'gen.pl', correct: false, practicedAt: new Date(2026, 10, 24, 9).toISOString() },
      { noteId: 'n1', key: 'gen.pl', correct: true, practicedAt: new Date(2026, 10, 24, 9).toISOString() },
      { noteId: 'n2', key: 'gen.pl', correct: false, practicedAt: new Date(2026, 10, 24, 9).toISOString() },
      { noteId: 'n1', key: 'gen.pl', correct: false, practicedAt: new Date(2026, 10, 30, 5).toISOString() },
    ];
    expect(formsMisses(records, (id) => id === 'n1', MONDAY, end)).toEqual({ endings: 1, gender: 1 });
  });
});

describe("the server's count of the phone's misses", () => {
  it('splits it into the reasons given on Again and Forms practice, a missed sense as a meaning', () => {
    const got = serverMisses([
      { source: 'card', reason: 'ending', count: 3 },
      { source: 'card', reason: 'sense:2', count: 1 },
      { source: 'card', reason: 'meaning', count: 1 },
      { source: 'forms', reason: 'gender', count: 2 },
      { source: 'forms', reason: 'endings', count: 4 },
    ]);
    expect([...got.cards]).toEqual([['ending', 3], ['meaning', 2]]);
    expect(got.forms).toEqual({ endings: 4, gender: 2 });
  });
});

describe('what was missed most', () => {
  it('puts each source\'s misses under one name, most first', () => {
    const themes = missThemes({
      cards: new Map([['ending', 4], ['gender', 2], ['meaning', 1]]),
      forms: { endings: 3, gender: 0 },
      grammar: [{ point: 'pl.aspect', name: 'Verb aspect', misses: 11 }],
      journal: [
        { kind: 'case:instrumental', name: 'Instrumental ending', point: null, count: 2 },
        { kind: 'pl.aspect', name: 'Verb aspect', point: 'pl.aspect', count: 1 },
        { kind: 'word_order', name: 'Word order', point: null, count: 1 },
      ],
      situations: [{ kind: 'word_order', name: 'Word order', point: null, count: 3 }],
      sentences: [{ kind: 'case:genitive', name: 'Genitive ending', point: null, count: 1 }],
      talk: [{ kind: 'word_order', name: 'Word order', point: null, count: 2 }],
      replies: [{ kind: 'word_order', name: 'Word order', point: null, count: 1 }],
    });
    expect(themes.map((t) => [t.key, t.label, t.count, t.sources])).toEqual([
      ['grammar:pl.aspect', 'Verb aspect', 12, ['grammar', 'journal']],
      ['endings', 'Endings', 10, ['cards', 'forms', 'journal', 'sentences']],
      ['journal:word_order', 'Word order', 7, ['journal', 'situations', 'talk', 'replies']],
      ['gender', 'Gender', 2, ['cards']],
      ['meaning', 'Meanings', 1, ['cards']],
    ]);
    expect(sourcesText(['cards', 'forms', 'journal'])).toBe('cards, forms practice and your journal');
    expect(sourcesText(['grammar'])).toBe('grammar drills');
    expect(sourcesText(['journal', 'situations', 'sentences'])).toBe('your journal, Situations and Sentences');
    expect(sourcesText(['situations', 'talk'])).toBe('Situations and One-minute talk');
    expect(sourcesText(['replies'])).toBe('Replying cards');
  });
});

describe('the focus', () => {
  it('opens the drill for a theme that has one, and none for the rest', () => {
    expect(focusDrill('endings', 'pl', 'Polski')).toEqual({ pathname: '/forms-practice', params: { deck: 'Polski' } });
    expect(focusDrill('gender', 'pl', 'Polski')).toEqual({ pathname: '/forms-practice', params: { deck: 'Polski', groups: '["gender"]' } });
    expect(focusDrill('endings', 'pl', undefined)).toBeNull();
    expect(focusDrill('tone', 'th', undefined)).toEqual({ pathname: '/tool', params: { id: 'hearing', language: 'th', group: 'tones' } });
    expect(focusDrill('tone', 'pl', 'Polski')).toBeNull();
    // Whatever Hearing sounds practices for a miss in the language, as Review's session end offers it.
    expect(focusDrill('tone', 'nb', 'Norsk')).toEqual({ pathname: '/tool', params: { id: 'hearing', language: 'nb', group: 'tones' } });
    expect(focusDrill('vowel-length', 'th', undefined)).toEqual({ pathname: '/tool', params: { id: 'hearing', language: 'th', group: 'vowels' } });
    expect(focusDrill('meaning', 'pl', 'Polski')).toBeNull();
    expect(focusDrill('journal:word_order', 'pl', 'Polski')).toBeNull();
    expect(focusDrill('grammar:no.such', 'pl', 'Polski')).toBeNull();
    expect(focusDrill('grammar:es.preterite', 'es', 'Español')?.params.id ?? focusDrill('grammar:es.preterite', 'es', 'Español')?.pathname).toBeTruthy();
  });

  it("keeps this week's focus beside one chosen for a later week", () => {
    const now = { key: 'tone', label: 'Tones', week: '2026-11-30' };
    const later = { key: 'endings', label: 'Endings', week: '2026-12-07' };
    // The weekly test's results choose next week's while this week's is still in use.
    const both = withFocus(now, later, '2026-11-30');
    expect(both).toEqual({ ...now, next: later });
    expect(parseWeekFocus(JSON.stringify({ pl: both }))).toEqual({ pl: both });
    expect(activeFocus({ pl: both! }, 'pl', '2026-11-30')).toEqual(now);
    expect(activeFocus({ pl: both! }, 'pl', '2026-12-07')).toEqual(later);
    // Choosing or clearing this week's leaves the later one waiting.
    const other = { key: 'aspect', label: 'Aspect', week: '2026-11-30' };
    expect(withFocus(both!, other, '2026-11-30')).toEqual({ ...other, next: later });
    expect(withFocus(both!, null, '2026-11-30')).toEqual(later);
    // Once that week comes, last week's is dropped with the next change, and clearing leaves nothing.
    expect(withFocus(both!, null, '2026-12-07')).toBeNull();
    expect(withFocus(undefined, later, '2026-11-30')).toEqual(later);
    expect(withFocus(now, null, '2026-11-30')).toBeNull();
  });

  it('is kept by language, and lapses when its week ends', () => {
    const kept = parseWeekFocus(JSON.stringify({ pl: { key: 'endings', label: 'Endings', week: '2026-11-30' }, es: { key: 1 } }));
    expect(kept).toEqual({ pl: { key: 'endings', label: 'Endings', week: '2026-11-30' } });
    expect(activeFocus(kept, 'pl', '2026-11-30')?.key).toBe('endings');
    expect(activeFocus(kept, 'pl', '2026-12-07')).toBeNull();
    expect(activeFocus(kept, 'es', '2026-11-30')).toBeNull();
    expect(parseWeekFocus('nonsense')).toEqual({});
    expect(parseWeekFocus(null)).toEqual({});
  });
});
