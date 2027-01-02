import { describe, expect, it } from 'vitest';
import type { SituationFeedback, SituationTurn } from '../../src/reader/api';
import { CONVERSATIONS_KEPT, conversationRow, conversationsIn, parsePastConversations, pastConversation, withConversation, withFeedback, withoutConversation, type PastConversation } from '../../src/reader/pastConversations';
import { makeStranger } from '../../src/reader/picture/strangers';
import { startAgain, startChat, startFriendChat, startPictureChat, tryAgain, withMine, withTheirs } from '../../src/reader/situations';

const roles = { you: 'a customer', them: 'the vendor', name: 'Noi', gender: 'female' as const };
const turn = (line: string, over: Partial<SituationTurn> = {}): SituationTurn => ({ line, english: 'x', words: [], unknown: [], done: false, audio: 'key', ...over });
const feedback = (...verdicts: ('right' | 'wrong')[]): SituationFeedback => ({ lines: verdicts.map((verdict, i) => ({ index: i * 2 + 1, verdict: verdict as never, corrected: 'c', note: 'n' })), words: [] });
const chat = withMine(withTheirs(startChat('th', 'Buying fruit'), turn('รับอะไรดีคะ', { roles })), 'ขอมะม่วงครับ');
const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).getTime();
const past = (when: number, language: 'th' | 'pl' = 'th'): PastConversation => pastConversation({ ...chat, language }, feedback('right', 'wrong'), true, when);

describe('a conversation kept', () => {
  it('comes back from the file as it went, without recordings', () => {
    const one = pastConversation(chat, feedback('right'), true, at(20));
    expect(one.chat.lines).toEqual([{ speaker: 'them', turn: turn('รับอะไรดีคะ', { roles, audio: null }) }, { speaker: 'you', text: 'ขอมะม่วงครับ' }]);
    expect(parsePastConversations(JSON.parse(JSON.stringify([one])))).toEqual([one]);
  });

  it("leaves out the friend's memory and the time before", () => {
    const friend = withMine(withTheirs(startFriendChat('th', ['You have a cat.'], true), turn('a')), 'b');
    expect(pastConversation(friend, feedback('right'), false, 1).chat.friend).toEqual({ memory: [], remember: true });
    const again = startAgain({ language: 'th', scene: 'x', roles, last: [{ speaker: 'you', text: 'a' }], before: ['It rained.'] });
    expect(pastConversation(again, feedback(), false, 1).chat.again).toEqual({ last: [], before: ['It rained.'] });
  });

  it('keeps the evening a call was about, for a line of it to be tried again', () => {
    const night = { again: false, facts: ['Her name is Ploy (พลอย).', 'She loves dogs.'], missing: ['what she does'], shared: 'love dogs' };
    const one = pastConversation(withMine(withTheirs(startFriendChat('th', [], true, night), turn('a')), 'b'), feedback('right'), true, 1);
    expect(parsePastConversations(JSON.parse(JSON.stringify([one])))).toEqual([one]);
    expect(parsePastConversations([{ ...one, chat: { ...one.chat, friend: { ...one.chat.friend, lastNight: { facts: 3 } } } }])[0]!.chat.friend).toEqual({ memory: [], remember: true });
  });

  it('keeps a picture described with what was drawn, and leaves out one with something this app has no drawing for', () => {
    const described = withMine(withTheirs(startPictureChat('th', { things: [{ thing: 'cat', state: 'sleeping' }] }), turn('a', { draw: [{ thing: 'cat', gone: true }] })), 'b');
    described.lines.push(described.lines[0]!, { speaker: 'you', text: 'c', about: 'cat' });
    const one = pastConversation(described, { ...feedback('right'), said: ['c'], called: [{ thing: 'cat', word: 'แมว' }] }, true, 1);
    expect(parsePastConversations(JSON.parse(JSON.stringify([one])))).toEqual([one]);
    expect(parsePastConversations([{ ...one, chat: { ...one.chat, picture: { things: [{ thing: 'unicorn' }] } } }])).toEqual([]);
  });

  it('keeps what was pointed at on the bar’s menu, and the amounts a bill was taken for', () => {
    const bar = { ...makeStranger('th'), menu: [{ id: 'fish' as const, price: 180 }] };
    const met = { who: 'waiter' as const, told: [], heard: [], mood: 'talking' as const, order: [], bill: true as const };
    const chat = { ...startPictureChat('th', bar), lines: [{ speaker: 'you' as const, text: 'b', about: 'fish' as const }, { speaker: 'them' as const, turn: { ...turn('a'), met }, caught: [160, 180] }], done: true };
    const one = pastConversation(chat, feedback('right'), true, 1);
    expect(parsePastConversations(JSON.parse(JSON.stringify([one])))[0]?.chat.lines).toMatchObject(chat.lines.map((l) => ('turn' in l ? { ...l, turn: { met } } : l)));
  });

  it('keeps a try again as its own, with what was said the time before', () => {
    const first = pastConversation(chat, feedback('wrong'), true, 1);
    const second = withMine(tryAgain(first.chat, 1, first.feedback)!, 'ขอมะม่วงหน่อยครับ');
    const all = withConversation([first], pastConversation(second, feedback('right'), true, 2));
    expect(all.map((p) => p.chat.retry)).toEqual([{ from: 1, said: 'ขอมะม่วงครับ', corrected: 'c' }, undefined]);
    expect(parsePastConversations(JSON.parse(JSON.stringify(all)))).toEqual(all);
  });
});

it('can be deleted, with the others left as they were', () => {
  const all = [past(at(21)), past(at(20), 'pl')];
  expect(withoutConversation(all, all[0]!.id)).toEqual([all[1]]);
  expect(withoutConversation(all, 'x')).toEqual(all);
});

describe('one carried on after feedback partway', () => {
  it('takes the place of how it was then, with the word wanted', () => {
    const missing = { word: 'ปลาเผา', english: 'grilled fish' };
    const all = [past(3), { ...past(2), wanted: [missing] }, past(1)] as PastConversation[];
    const got = withConversation(all, past(4), 2);
    expect(got.map((p) => p.at)).toEqual([4, 3, 1]);
    expect(got[0]!.wanted).toEqual([missing]);
    expect(withConversation(all, past(4)).map((p) => p.at)).toEqual([4, 3, 2, 1]);
  });
});

describe('a line said to be no mistake', () => {
  it('counts as right in the one it was in, and is still so once read back', () => {
    const all = [past(2), past(1)];
    const marked = { ...all[1].feedback, lines: all[1].feedback.lines.map((l) => ({ ...l, correction: 9, dismissed: true })) };
    const got = parsePastConversations(JSON.parse(JSON.stringify(withFeedback(all, 1, marked))));
    expect(got.map((p) => conversationRow(p, new Date(2026, 11, 23, 12), 4).right)).toEqual(['1 of 2 right', '2 of 2 right']);
    expect(got[1].feedback).toEqual(marked);
  });
});

describe('the list', () => {
  it('has the newest first and drops the oldest past the most kept, in its own language only', () => {
    let all: PastConversation[] = [past(0, 'pl')];
    for (let i = 1; i <= CONVERSATIONS_KEPT + 2; i++) all = withConversation(all, past(i));
    expect(conversationsIn(all, 'th')).toHaveLength(CONVERSATIONS_KEPT);
    expect(conversationsIn(all, 'th')[0].at).toBe(CONVERSATIONS_KEPT + 2);
    expect(conversationsIn(all, 'pl')).toHaveLength(1);
  });

  it('says what each was, when, and how many lines were right', () => {
    const now = new Date(2026, 11, 23, 12);
    expect(conversationRow(past(at(23, 9)), now, 4)).toEqual({ title: 'Buying fruit', when: 'Today', right: '1 of 2 right' });
    expect(conversationRow(past(at(22)), now, 4).when).toBe('Yesterday');
    // 1 AM belongs to the study day before.
    expect(conversationRow(past(at(23, 1)), now, 4).when).toBe('Yesterday');
    const friend = pastConversation(startFriendChat('th', [], false), feedback(), true, at(23));
    expect(conversationRow(friend, now, 4)).toEqual({ title: 'Just talk with Mali', when: 'Today' });
  });

  it('leaves out one that can\'t be read whole', () => {
    const good = past(1);
    const raw = (change: object) => ({ ...JSON.parse(JSON.stringify(good)), ...change });
    expect(parsePastConversations([
      null, raw({ id: 3 }), raw({ chat: { ...good.chat, roles: null } }), raw({ chat: { ...good.chat, lines: [...good.chat.lines, { speaker: 'them' }] } }),
      raw({ chat: { ...good.chat, lines: [] } }), raw({ feedback: { words: [] } }), raw({}),
    ])).toEqual([good]);
    expect(parsePastConversations('x')).toEqual([]);
  });
});
