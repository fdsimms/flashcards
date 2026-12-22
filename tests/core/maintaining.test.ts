import { describe, expect, it } from 'vitest';
import {
  dayWord, EASY_TEXT_EVERY, easyTextOn, easyTextsDue, easyTextTurn, freshKept, languagesWithCards, languageWeeks, maintainedDecks, nextEasyText, parseMaintaining, splitMaintained,
  type EasyTextInput,
} from '../../src/core/maintaining';
import type { Answer } from '../../src/core/stats';
import { addDays } from '../../src/core/vacation';
import type { Language } from '../../src/reader/api';
import { LANGUAGE_ORDER } from '../../src/reader/languages';

const TODAY = '2026-12-22';
const ROOT = '👅 Languages';

describe('the languages kept', () => {
  it('reads each with the day it was set, and drops what is not one', () => {
    expect([...parseMaintaining({ pl: '2026-12-22', ja: '2026-12-01' })].sort()).toEqual([['ja', '2026-12-01'], ['pl', '2026-12-22']]);
    expect(parseMaintaining({ pl: 3, xx: '2026-12-22', th: 'soon' }).size).toBe(0);
    for (const v of [null, undefined, 'pl', ['pl'], 7]) expect(parseMaintaining(v).size).toBe(0);
  });

  it('covers a language deck, its subdecks and its skills, however the deck is named', () => {
    const is = maintainedDecks(new Map([['pl', TODAY]]));
    for (const d of ['Polski', 'Polski::Tier 1', 'Polish::Skills', `${ROOT}::🇵🇱 Polski::Tier 2`]) expect([d, is(d)]).toEqual([d, true]);
    for (const d of [ROOT, 'Thai', 'Trivia', `${ROOT}::🐘 ภาษาไทย`]) expect([d, is(d)]).toEqual([d, false]);
    expect(maintainedDecks(new Map())('Polski')).toBe(false);
  });

  it('lists the languages there are cards in', () => {
    expect(languagesWithCards([{ deck: 'Polski', total: 4 }, { deck: 'Thai', total: 0 }, { deck: 'Trivia', total: 9 }, { deck: 'Deutsch::Tier 1', total: 1 }]).sort()).toEqual(['de', 'pl']);
  });
});

describe('the Decks tab', () => {
  it('moves a maintained language to the left edge with its subdecks, and leaves the deck it was in', () => {
    const rows = [
      { deck: ROOT, depth: 0 },
      { deck: `${ROOT}::Polski`, depth: 1 },
      { deck: `${ROOT}::Polski::Tier 1`, depth: 2 },
      { deck: `${ROOT}::Russian`, depth: 1 },
      { deck: `${ROOT}::Thai`, depth: 1 },
      { deck: 'Trivia', depth: 0 },
    ];
    const { learning, maintaining } = splitMaintained(rows, maintainedDecks(new Map([['pl', TODAY], ['ru', TODAY]])));
    expect(learning).toEqual([rows[0], rows[4], rows[5]]);
    expect(maintaining).toEqual([{ deck: `${ROOT}::Polski`, depth: 0 }, { deck: `${ROOT}::Polski::Tier 1`, depth: 1 }, { deck: `${ROOT}::Russian`, depth: 0 }]);
  });

  it('is the same list with nothing maintained', () => {
    const rows = [{ deck: 'Polski', depth: 0 }, { deck: 'Thai', depth: 0 }];
    expect(splitMaintained(rows, () => false)).toEqual({ learning: rows, maintaining: [] });
  });
});

describe('the week', () => {
  const start = new Date(2026, 11, 14, 4);
  const answer = (cardId: string, at: Date, o: Partial<Answer> = {}): Answer => ({ cardId, at, takenMs: 60_000, wasNew: false, preview: false, ...o }) as Answer;
  const decks: Record<string, string> = { p: 'Polski', s: 'Polski::Skills', t: 'Thai', q: 'Trivia' };
  const weeks = languageWeeks({
    answers: [
      answer('t', new Date(2026, 11, 15, 9), { wasNew: true }),
      answer('t', new Date(2026, 11, 21, 1)), // before 4 AM on Monday, so still last week's Sunday
      answer('p', new Date(2026, 11, 16, 9), { wasNew: true }),
      answer('s', new Date(2026, 11, 16, 9), { wasNew: true, takenMs: 10_000 }),
      answer('p', new Date(2026, 11, 16, 9), { preview: true }),
      answer('p', new Date(2026, 11, 14, 3)), // the week before
      answer('p', new Date(2026, 11, 21, 5)), // this week
      answer('q', new Date(2026, 11, 16, 9), { wasNew: true }),
      answer('gone', new Date(2026, 11, 16, 9), { wasNew: true }),
    ],
    deckOf: (id) => decks[id], languages: ['ja', 'pl', 'th'], start, dayStartsAtHour: 4,
  });

  it('adds up each language in its study week, the most minutes first, and one with none', () => {
    expect(weeks).toEqual([{ language: 'th', minutes: 2, fresh: 1 }, { language: 'pl', minutes: 1, fresh: 2 }, { language: 'ja', minutes: 0, fresh: 0 }]);
  });

  it('says how many new cards would still have come', () => {
    expect(freshKept(weeks, new Map())).toEqual({ kept: 3, all: 3 });
    expect(freshKept(weeks, new Map([['pl', TODAY]]))).toEqual({ kept: 1, all: 3 });
  });
});

describe('the easy text every two weeks', () => {
  const input = (languages: readonly Language[], heard: Partial<Record<Language, string>> = {}, since = '2026-01-01'): EasyTextInput => ({
    maintaining: new Map(languages.map((l) => [l, since])), heard: (l) => heard[l], enough: () => true,
  });

  it('comes round every fourteen days, on a day of its own in each language', () => {
    const turns = LANGUAGE_ORDER.slice(0, EASY_TEXT_EVERY).map((l) => easyTextTurn(l, TODAY));
    expect(new Set(turns).size).toBe(turns.length);
    for (const l of LANGUAGE_ORDER) {
      const turn = easyTextTurn(l, TODAY);
      expect(turn <= TODAY && turn > addDays(TODAY, -EASY_TEXT_EVERY)).toBe(true);
      expect(easyTextTurn(l, turn)).toBe(turn);
      expect(easyTextTurn(l, addDays(turn, EASY_TEXT_EVERY - 1))).toBe(turn);
      expect(easyTextTurn(l, addDays(turn, EASY_TEXT_EVERY))).toBe(addDays(turn, EASY_TEXT_EVERY));
    }
  });

  it('waits from its turn until it is heard, and then for the next turn', () => {
    const turn = easyTextTurn('pl', TODAY);
    const after = addDays(turn, 3);
    expect(easyTextOn(input(['pl']), after)).toEqual({ language: 'pl', turn });
    // Heard that day, it stays in the day's plan, checked off, and is gone the day after.
    expect(easyTextOn(input(['pl'], { pl: after }), after)?.language).toBe('pl');
    expect(easyTextOn(input(['pl'], { pl: after }), addDays(after, 1))).toBeNull();
    expect(easyTextOn(input(['pl'], { pl: after }), addDays(turn, EASY_TEXT_EVERY))?.language).toBe('pl');
  });

  it('counts only turns since the language was set, and only a language with the words for one', () => {
    const turn = easyTextTurn('pl', TODAY);
    expect(easyTextOn(input(['pl'], {}, addDays(turn, 1)), addDays(turn, 2))).toBeNull();
    expect(easyTextOn(input(['pl'], {}, turn), turn)?.language).toBe('pl');
    expect(easyTextOn({ ...input(['pl']), enough: () => false }, turn)).toBeNull();
  });

  it('brings one a day, taking turns when several wait', () => {
    const three = input(['pl', 'ru', 'de']);
    expect(easyTextsDue(three, TODAY)).toHaveLength(3);
    const days = Array.from({ length: 3 }, (_, i) => easyTextOn(three, addDays(TODAY, i))!.language);
    expect(new Set(days).size).toBeGreaterThan(1);
    // The one that comes that day being heard doesn't bring another in its place.
    const first = easyTextOn(three, TODAY)!.language;
    expect(easyTextOn(input(['pl', 'ru', 'de'], { [first]: TODAY }), TODAY)!.language).toBe(first);
  });

  it('says when the next one is', () => {
    const turn = easyTextTurn('pl', TODAY);
    expect(nextEasyText(input(['pl'], { pl: turn }), turn)).toEqual({ language: 'pl', day: addDays(turn, EASY_TEXT_EVERY) });
    expect(nextEasyText(input(['pl']), turn)).toEqual({ language: 'pl', day: turn });
    expect(nextEasyText(input([]), TODAY)).toBeNull();
    expect(nextEasyText({ ...input(['pl']), enough: () => false }, TODAY)).toBeNull();
  });

  it('names a day as a person would', () => {
    // December 22, 2026 is a Tuesday.
    expect([0, 1, 3, 6, 7, 13].map((n) => dayWord(addDays(TODAY, n), TODAY))).toEqual(['today', 'tomorrow', 'Friday', 'Monday', 'December 29', 'January 4']);
  });
});
