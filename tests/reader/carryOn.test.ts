import { describe, expect, it } from 'vitest';
import type { Correction, EarlierOutcome, SituationFeedback, SituationTurn } from '../../src/reader/api';
import { canCarryOn, carryOn, NOTHING_SINCE, sinceThen, wholeChat, wholeFeedback } from '../../src/reader/carryOn';
import { canFinish, linesToCheck, mostLines, startChat, startPictureChat, tryAgain, withMine, withTheirs, type Chat } from '../../src/reader/situations';
import { withLooked, withTries, type Missing } from '../../src/reader/trying';

const turn = (over: Partial<SituationTurn> = {}): SituationTurn => ({ line: 'x', english: 'x', words: [], unknown: [], done: false, audio: null, ...over });
const correction = (id: number): Correction => ({ id, source: 'situations', name: 'Word order', written: 'a', corrected: `said ${id}`, english: `Say ${id}`, note: '', at: '2027-01-01T10:00:00' });
const FISH: Missing = { word: 'ปลาเผา', english: 'grilled fish' };
const begun = (over: { sent?: Correction[]; missing?: Missing } = {}): Chat => withTheirs(withTries(startChat('th', 'x'), { sent: over.sent ?? [], missing: over.missing }), turn());
const say = (chat: Chat, line: string, over: Partial<SituationTurn> = {}): Chat => withTheirs(withMine(chat, line), turn(over));
const judged = (index: number, over: Partial<SituationFeedback['lines'][number]> = {}): SituationFeedback['lines'][number] => ({ index, verdict: 'right', corrected: 'c', note: '', ...over });
const feedback = (lines: SituationFeedback['lines'], over: Partial<SituationFeedback> = {}): SituationFeedback => ({ lines, words: [], ...over });
const went = (id: number, outcome: EarlierOutcome['outcome']): EarlierOutcome => ({ id, outcome });

describe('going on after feedback', () => {
  it('can, until the other person has ended it or there is no room for a line and its reply', () => {
    const chat = say(begun(), 'a');
    expect(canCarryOn(chat)).toBe(true);
    expect(canCarryOn({ ...chat, done: true })).toBe(false);
    const most = mostLines(chat), long = (n: number): Chat => ({ ...chat, lines: Array.from({ length: n }, (_, i) => chat.lines[(i + most - n) % 2]!) });
    // Theirs is the last of these, so the learner's next one and its reply are the two there has to be room for.
    const theirs = (n: number): Chat => ({ ...chat, lines: [...long(n - 1).lines, chat.lines[0]!] });
    expect([canCarryOn(theirs(most - 2)), canCarryOn(theirs(most - 1))]).toEqual([true, false]);
    const mine = (n: number): Chat => ({ ...chat, lines: [...long(n - 1).lines, chat.lines[1]!] });
    expect([canCarryOn(mine(most - 3)), canCarryOn(mine(most - 2))]).toEqual([true, false]);
  });

  it('has only the lines said since to check', () => {
    const on = carryOn(say(begun(), 'a'), feedback([judged(1)]), 5);
    expect(canFinish(on)).toBe(false);
    expect([...linesToCheck(say(on, 'b'))]).toEqual([[3, 'b']]);
    expect(on.lines).toHaveLength(3);
  });

  it('still has to say what hasn’t come up, and nothing else', () => {
    const chat = withLooked(withLooked(say(begun({ sent: [correction(1), correction(2), correction(3)], missing: FISH }), 'a'), 1), 2);
    const on = carryOn(chat, feedback([judged(1)], { earlier: [went(1, 'right'), went(2, 'unused'), went(3, 'missed')] }), 5);
    expect(on.earlier?.map((c) => c.id)).toEqual([2]);
    expect(on).toMatchObject({ missing: FISH, looked: [2] });
    const all = carryOn(say(chat, 'ขอปลาเผาครับ'), feedback([judged(1)], { earlier: [1, 2, 3].map((id) => went(id, 'right')) }), 5);
    expect([all.earlier, all.missing, all.looked]).toEqual([undefined, undefined, undefined]);
  });

  it('is the one conversation again once it is over, with all there was to try to say', () => {
    const chat = withLooked(say(begun({ sent: [correction(1), correction(2)], missing: FISH }), 'a'), 1);
    const on = withLooked(say(carryOn(chat, feedback([judged(1)], { earlier: [went(1, 'right'), went(2, 'unused')] }), 5), 'b'), 'word');
    const whole = wholeChat(on);
    expect(whole).toEqual({ ...chat, lines: on.lines, looked: [1, 'word'] });
    expect(wholeChat(whole)).toBe(whole);
  });

  it('can be done more than once, and is still one conversation', () => {
    const first = carryOn(say(begun({ sent: [correction(1), correction(2)] }), 'a'), feedback([judged(1)], { earlier: [went(1, 'right'), went(2, 'unused')] }), 5);
    const said = say(first, 'b'), all = wholeFeedback(said, feedback([judged(3, { verdict: 'wrong' })], { earlier: [went(2, 'missed')] }));
    const second = carryOn(said, all, 9);
    expect(second.soFar).toMatchObject({ at: 9, earlier: [{ id: 1 }, { id: 2 }], feedback: { lines: [{ index: 1 }, { index: 3 }], earlier: [went(1, 'right'), went(2, 'missed')] } });
    expect(second.soFar?.checkFrom).toBeUndefined();
    expect(second.checkFrom).toBe(5);
    expect(wholeChat(second).checkFrom).toBeUndefined();
  });

  it('keeps where a second try at a line began', () => {
    const again = say(tryAgain(say(say(begun(), 'a'), 'b'), 3, feedback([judged(1), judged(3, { verdict: 'wrong' })]))!, 'c');
    const on = carryOn(again, feedback([judged(3)]), 5);
    expect([on.checkFrom, on.retry, wholeChat(on).checkFrom]).toEqual([5, undefined, 3]);
  });
});

describe('the feedback on all of it', () => {
  const chat = say(carryOn(say(begun(), 'a'), feedback([judged(1, { verdict: 'wrong', correction: 7 })], { words: [{ word: 'Kot', english: 'cat', why: 'heard' }], kept: 1 }), 5), 'b');

  it('is what there was and what has come since', () => {
    const got = feedback([judged(3, { verdict: 'wrong', correction: 8 })], { words: [{ word: 'kot', english: 'cat', why: 'heard' }, { word: 'pies', english: 'dog', why: 'asked' }], kept: 1 });
    const all = wholeFeedback(chat, got);
    expect(all.lines.map((l) => l.index)).toEqual([1, 3]);
    expect(all.words.map((w) => w.word)).toEqual(['Kot', 'pies']);
    expect(all.kept).toBe(2);
    expect(sinceThen(chat, all)).toMatchObject({ lines: [{ index: 3 }], words: [{ word: 'pies' }], kept: 1 });
    // Nothing was said before the first of it.
    expect([wholeFeedback(begun(), got), sinceThen(begun(), got)]).toEqual([got, got]);
  });

  it('is the same as before with nothing said since', () => {
    expect(wholeFeedback(chat, NOTHING_SINCE)).toEqual(chat.soFar!.feedback);
  });

  it('leaves out a line gone back past since, and one said to be no mistake', () => {
    const before = tryAgain(chat, 1, null)!;
    expect(before.checkFrom).toBe(1);
    expect(wholeFeedback(before, feedback([judged(1)], { kept: 0 }))).toMatchObject({ lines: [{ index: 1, verdict: 'right' }], kept: 0 });
    const marked: Chat = { ...chat, soFar: { ...chat.soFar!, feedback: { ...chat.soFar!.feedback, lines: [judged(1, { correction: 7, dismissed: true })] } } };
    expect(wholeFeedback(marked, feedback([judged(3, { correction: 8 })], { kept: 1 })).kept).toBe(1);
  });

  it('goes back to the same conversation from a line said in the middle of it, and to another from How it went', () => {
    expect(tryAgain(chat, 3, null)?.soFar).toEqual(chat.soFar);
    expect(tryAgain(chat, 3, feedback([]))?.soFar).toBeUndefined();
  });

  it('has what was asked for, pointed at and misunderstood in either part', () => {
    const words = { heard: 'ม้า', heard_english: 'horse', meant: 'หมา', meant_english: 'dog' };
    const was = feedback([judged(1)], { called: [{ thing: 'cat', word: 'แมว' }, { thing: 'dog', word: 'หมา' }], named: [{ index: 1, line: 'a' }] as SituationFeedback['named'], mixed: [{ number: 1, ...words }], said: ['old'] });
    const on = say(carryOn(say(startPictureChat('th', { things: [] }), 'a'), was, 5), 'b');
    const got = feedback([judged(3)], { called: [{ thing: 'dog', word: 'น้องหมา' }], named: [{ index: 1, line: 'again' }, { index: 3, line: 'b' }] as SituationFeedback['named'], mixed: [{ number: 2, ...words }], said: ['new'] });
    const all = wholeFeedback({ ...on, checkFrom: 2 }, got);
    expect(all.called?.map((c) => c.word)).toEqual(['แมว', 'น้องหมา']);
    expect(all.named?.map((n) => n.line)).toEqual(['a', 'b']);
    expect(all.mixed?.map((m) => m.number)).toEqual([1, 2]);
    expect(all.said).toEqual(['new']);
    // What was understood is numbered in order, which a line taken out changes.
    expect(wholeFeedback({ ...on, checkFrom: 1 }, got).mixed?.map((m) => m.number)).toEqual([2]);
  });
});
