import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../src/reader/api';
import { carryOn } from '../../src/reader/carryOn';
import type { Met } from '../../src/reader/picture/meeting';
import { makeStranger } from '../../src/reader/picture/strangers';
import { startChat, startFriendChat, startPictureChat, withMine, withTheirs, type Chat } from '../../src/reader/situations';
import { goneBackTo, parseUnfinished, UNFINISHED_DAYS, UNFINISHED_KEPT, unfinishedIn, unfinishedRow, withoutUnfinished, withUnfinished, worthKeeping, type Unfinished } from '../../src/reader/unfinished';

const roles = { you: 'a customer', them: 'the vendor', name: 'Noi', gender: 'female' as const };
const turn = (over: Partial<SituationTurn> = {}): SituationTurn => ({ line: 'x', english: 'x', words: [], unknown: [], done: false, audio: 'key', ...over });
const said = (chat: Chat, over: Partial<SituationTurn> = {}): Chat => withTheirs(withMine(withTheirs(chat, turn(over)), 'a'), turn());
const fruit = said(startChat('th', 'Buying fruit'), { roles });
const day = (n: number, hour = 12) => new Date(2027, 0, n, hour).getTime();
const one = (started: number, chat: Chat = fruit, at = started): Unfinished => ({ started, at, handsFree: true, heardOnly: false, chat });
const NOW = new Date(2027, 0, 9, 12);

describe('the conversations kept to go on with', () => {
  it('are ones with something said that has had no feedback, or that go on after some', () => {
    expect(worthKeeping(withTheirs(startChat('th', 'x'), turn()))).toBe(false);
    expect(worthKeeping(fruit)).toBe(true);
    expect(worthKeeping(carryOn(fruit, { lines: [], words: [] }, 5))).toBe(true);
  });

  it('are there once each, as they were last, the newest few in each language', () => {
    const polish = one(1, { ...fruit, language: 'pl' });
    let all = [polish];
    for (let i = 1; i <= UNFINISHED_KEPT + 1; i++) all = withUnfinished(all, one(day(i)));
    expect(all.map((u) => u.started)).toEqual([day(4), day(3), day(2), 1]);
    all = withUnfinished(all, one(day(2), fruit, day(5)));
    expect(all.map((u) => u.at)).toEqual([day(5), day(4), day(3), 1]);
    expect(withoutUnfinished(all, day(4)).map((u) => u.started)).toEqual([day(2), day(3), 1]);
  });

  it("don't say what a friend remembers", () => {
    expect(withUnfinished([], one(1, said(startFriendChat('th', ['You have a cat.'], true))))[0]!.chat.friend).toEqual({ memory: [], remember: true });
  });

  it('show in their own language until they are too old', () => {
    const all = [one(day(8)), one(day(9), { ...fruit, language: 'pl' }), one(NOW.getTime() - UNFINISHED_DAYS * 24 * 60 * 60 * 1000)];
    expect(unfinishedIn(all, 'th', NOW.getTime()).map((u) => u.started)).toEqual([day(8)]);
  });
});

describe('the row of one', () => {
  const met = (over: Partial<Met>): Partial<SituationTurn> => ({ met: { who: 'stranger', told: [], heard: [], mood: 'talking', ...over } });
  it('says who it goes on with, where that was and when', () => {
    expect(unfinishedRow(one(day(8)), NOW, 4)).toEqual({ title: 'Keep talking with Noi', what: 'Buying fruit', when: 'Yesterday' });
    expect(unfinishedRow(one(day(9), said(startFriendChat('th', [], false))), NOW, 4)).toEqual({ title: 'Keep talking with Mali', what: 'Just talk', when: 'Today' });
    expect(unfinishedRow(one(day(9), { ...fruit, done: true }), NOW, 4).title).toBe('See how it went with Noi');
  });

  it('names nobody at the bar whose name hasn’t come up', () => {
    const ploy = { ...makeStranger('th'), name: 'Ploy' }, title = (chat: Chat) => unfinishedRow(one(day(9), chat), NOW, 4).title;
    expect(unfinishedRow(one(day(9), said(startPictureChat('th', ploy), met({}))), NOW, 4)).toMatchObject({ title: 'Keep talking with the stranger', what: 'At the bar' });
    expect(title(said(startPictureChat('th', ploy), met({ told: ['name'] })))).toBe('Keep talking with Ploy');
    const back = { ...ploy, back: { times: 1, heard: [], was: {} } } as unknown as typeof ploy;
    expect(title(said(startPictureChat('th', back), met({})))).toBe("Keep talking with someone you've met");
  });
});

describe('going back to one', () => {
  it('has the recordings of their lines while the server does', () => {
    expect(goneBackTo(one(day(9)), day(9, 20))).toBe(fruit);
    const later = goneBackTo(one(day(7), fruit, day(9)), day(9, 20));
    expect(later.lines.map((l) => (l.speaker === 'them' ? l.turn.audio : l.text))).toEqual([null, 'a', null]);
  });

  it('is as it was left, feedback so far included', () => {
    const on = carryOn(fruit, { lines: [{ index: 1, verdict: 'right', corrected: 'a', note: '' }], words: [] }, 5);
    const all = [one(day(9), withMine(on, 'b')), one(day(8), { ...fruit, done: true })];
    expect(parseUnfinished(JSON.parse(JSON.stringify(all)))).toEqual(all);
  });

  it('leaves out one that can’t be read whole', () => {
    const good = one(day(9)), raw = (change: object) => ({ ...JSON.parse(JSON.stringify(good)), ...change });
    expect(parseUnfinished([null, raw({ started: 'x' }), raw({ chat: { ...fruit, roles: null } }), raw({ chat: { ...fruit, soFar: { at: 5 } } }), raw({ chat: { ...fruit, soFar: { at: 5, feedback: { words: [] } } } }), raw({})])).toEqual([good]);
    expect(parseUnfinished({})).toEqual([]);
  });
});
