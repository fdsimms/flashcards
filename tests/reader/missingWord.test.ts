import { describe, expect, it } from 'vitest';
import type { SituationFeedback } from '../../src/reader/api';
import { MISSING_DAYS, MISSING_TRIES, missingWord, withWanted } from '../../src/reader/missingWord';
import { parsePastConversations, pastConversation, type PastConversation } from '../../src/reader/pastConversations';
import { startChat, withMine, withTheirs } from '../../src/reader/situations';
import { withLooked, withTries, type Missing } from '../../src/reader/trying';

const NOW = new Date(2027, 0, 20, 12).getTime();
const DAY = 24 * 60 * 60 * 1000;
const roles = { you: 'a', them: 'b', name: 'Noi', gender: 'female' as const };
const FISH = { word: 'ปลาเผา', english: 'grilled fish' };
const TABLE = { word: 'โต๊ะ', english: 'table' };
type Word = SituationFeedback['words'][number];
const asked = (w: { word: string; english: string }, why: Word['why'] = 'asked'): Word => ({ ...w, why });

/** A conversation `days` ago in which these words were asked for, with `missing` to try to say and `line` the learner's. */
function past(days: number, words: Word[], { missing, line = 'a', looked, language = 'th' }: { missing?: Missing; line?: string; looked?: boolean; language?: 'th' | 'pl' } = {}): PastConversation {
  const turn = { line: 'x', english: 'x', words: [], unknown: [], done: false, audio: null, roles };
  let chat = withMine(withTheirs(withTries(startChat(language, 'x'), { sent: [], missing }), turn), line);
  if (looked) chat = withLooked(chat, 'word');
  return pastConversation(chat, { lines: [], words }, false, NOW - days * DAY);
}

describe('the word that was missing', () => {
  it("is still worked out when a word in the file can't be read", () => {
    const list = [past(1, [], { missing: FISH }), past(2, [asked(FISH)])];
    const broken = JSON.parse(JSON.stringify(list));
    broken[0].chat.missing = { word: 3 };
    broken[1].wanted = [null, { word: 'x' }];
    expect(parsePastConversations(broken)[0]!.chat).not.toHaveProperty('missing');
    expect(parsePastConversations(JSON.parse(JSON.stringify(list)))[0]!.chat.missing).toEqual(FISH);
    expect(missingWord(parsePastConversations(broken), 'th', NOW)).toEqual(FISH);
  });

  it('is the newest one asked for, not one only heard, of another language or from long ago', () => {
    expect(missingWord([past(1, [asked(TABLE, 'heard')]), past(2, [asked(FISH)]), past(3, [asked(TABLE)])], 'th', NOW)).toEqual(FISH);
    expect(missingWord([past(1, [asked(FISH)], { language: 'pl' })], 'th', NOW)).toBeUndefined();
    expect(missingWord([past(MISSING_DAYS, [asked(FISH)])], 'th', NOW)).toBeUndefined();
    expect(missingWord([past(1, [asked({ word: 'x', english: ' ' })])], 'th', NOW)).toBeUndefined();
  });

  it('comes first when the learner said afterwards that it was the one', () => {
    const list = [past(1, [asked(TABLE)]), past(2, [])];
    const wanted = withWanted(withWanted(list, list[0]!.at, FISH), list[0]!.at, FISH);
    expect(wanted[0]!.wanted).toEqual([FISH]);
    expect(missingWord(wanted, 'th', NOW)).toEqual(FISH);
    // And it's there when the file is read again.
    expect(missingWord(parsePastConversations(JSON.parse(JSON.stringify(wanted))), 'th', NOW)).toEqual(FISH);
  });

  it('is done once said from memory, and not when it was looked up', () => {
    const list = (looked: boolean) => [past(1, [], { missing: FISH, line: 'ขอปลาเผาครับ', looked }), past(2, [asked(FISH), asked(TABLE)])];
    expect(missingWord(list(false), 'th', NOW)).toEqual(TABLE);
    expect(missingWord(list(true), 'th', NOW)).toEqual(FISH);
  });

  it('gives way after a few conversations without it, saying which is the last', () => {
    const tried = (n: number) => [...Array.from({ length: n }, (_, i) => past(i + 1, [], { missing: FISH })), past(9, [asked(FISH)])];
    expect(missingWord(tried(MISSING_TRIES - 2), 'th', NOW)).toEqual(FISH);
    expect(missingWord(tried(MISSING_TRIES - 1), 'th', NOW)).toEqual({ ...FISH, last: true });
    expect(missingWord(tried(MISSING_TRIES), 'th', NOW)).toBeUndefined();
    // Asked for again since, it starts over.
    expect(missingWord([past(0, [asked(FISH)]), ...tried(MISSING_TRIES)], 'th', NOW)).toEqual(FISH);
  });
});
