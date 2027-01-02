import { readFileSync } from 'node:fs';
import { drill } from '../support/drills';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OfflineError } from '../../src/core/connection';
import type { Correction, SituationFeedback, SituationTurn, Word } from '../../src/reader/api';
import { COPY_DAYS, copyOf, hasCopy, markOf, NO_COPIES, parseCopies, sendCopies, toSend, withClear, withGone, withoutGone, withSent, type Copies } from '../../src/reader/conversationCopies';
import { pastConversation, type PastConversation } from '../../src/reader/pastConversations';
import { makeLesson, settledIn } from '../../src/reader/picture/lesson';
import { withBack } from '../../src/reader/picture/play';
import { makeStranger } from '../../src/reader/picture/strangers';
import { startChat, startFriendChat, startPictureChat, withMine, withTheirs, type Chat } from '../../src/reader/situations';
import { pier } from '../support/places';

const turn = (line: string, over: Partial<SituationTurn> = {}): SituationTurn => ({ line, english: 'Hello.', words: [], unknown: [], done: false, audio: 'key', ...over });
const feedback = (over: Partial<SituationFeedback> = {}): SituationFeedback => ({ lines: [{ index: 1, verdict: 'almost', corrected: 'c', note: 'n', correction: 7 }], words: [], ...over });
const roles = { you: 'a customer', them: 'the vendor', name: 'Noi', gender: 'female' as const };
const chat = withMine(withTheirs(startChat('th', 'Buying fruit'), turn('รับอะไรดีคะ', { roles })), 'ขอมะม่วงครับ');
/** Just after all of the ones here, which are at 1, 2 and so on. */
const NOW = 100, DAY = 24 * 60 * 60 * 1000;
const past = (at: number, over: { chat?: Chat; feedback?: SituationFeedback } = {}): PastConversation => pastConversation(over.chat ?? chat, over.feedback ?? feedback(), true, at);

describe('a copy', () => {
  it('has every line by its number, what Claude was told, and the feedback', () => {
    const at = new Date(2027, 0, 2, 20, 30).getTime();
    const copy = copyOf(past(at), 'khrap');
    expect(copy).toMatchObject({ language: 'th', title: 'Buying fruit', hands_free: true, told: { scene: 'Buying fruit', roles, particle: 'khrap' }, feedback: feedback() });
    expect(new Date(copy.at).getTime()).toBe(at);
    expect(copy.lines).toEqual([{ index: 0, speaker: 'them', text: 'รับอะไรดีคะ', english: 'Hello.' }, { index: 1, speaker: 'you', text: 'ขอมะม่วงครับ' }]);
    expect(copy.told).not.toHaveProperty('lines');
  });

  it('has the English of the words that were new, and of no others', () => {
    const word = (text: string, gloss: string) => ({ text, gloss, status: 'known' }) as Word;
    const one = withMine(withTheirs(startChat('th', 'x'), turn('a', { roles, words: [word('รับ', 'to take'), word('คะ', 'polite')], unknown: ['รับ'] })), 'b');
    expect(copyOf(past(1, { chat: one })).lines[0]).toMatchObject({ glosses: { รับ: 'to take' } });
  });

  it('says what a line did in a picture, and who it was with', () => {
    const met = { who: 'waiter' as const, told: [], heard: [], mood: 'talking' as const };
    const bar = { ...startPictureChat('th', makeStranger('th')), lines: [{ speaker: 'them' as const, turn: turn('a', { met }) }, { speaker: 'you' as const, text: 'b' }] };
    const copy = copyOf(past(1, { chat: bar }));
    expect(copy.lines[0]).toMatchObject({ waiter: true, did: met });
    expect(copy.told).toMatchObject({ picture: { game: 'meet' } });
  });

  it("says what the learner's line in a lesson was taken for, and which were put right there", () => {
    const judged = { heard: 'almost' as const, done: [], thing: 0 };
    const lesson = { ...startPictureChat('th', makeLesson({}, new Set())), lines: [{ speaker: 'them' as const, turn: turn('a') }, { speaker: 'you' as const, text: 'b' }, { speaker: 'them' as const, turn: turn('c', { judged }) }] };
    const copy = copyOf(past(1, { chat: lesson }));
    expect(copy.lines[2]).toMatchObject({ did: judged });
    expect(copy.told).toMatchObject({ roles: { name: 'Pim' }, picture: { game: 'lesson', lesson: { settled: settledIn(lesson) } } });
  });

  it("says what the learner's line in a drill was taken for", () => {
    const drilled = { heard: 'almost' as const, asks: 0, help: 2 as const, tries: 1 };
    const drilling = { ...startPictureChat('th', drill()), lines: [{ speaker: 'them' as const, turn: turn('a') }, { speaker: 'you' as const, text: 'b' }, { speaker: 'them' as const, turn: turn('c', { drilled }) }] };
    const copy = copyOf(past(1, { chat: drilling }));
    expect(copy.lines[2]).toMatchObject({ did: drilled });
    expect(copy.told).toMatchObject({ roles: { name: 'Pim' }, picture: { game: 'drill', drill: { title: 'แล้ว' } } });
  });

  it('says where a role-play goes on at the table', () => {
    const there = withMine(startPictureChat('th', { ...pier(), there: true as const }), 'ไปกี่โมงครับ'), back = { ...there, picture: withBack(pier(), there, { lines: [] }) };
    expect(copyOf(past(1, { chat: there })).told).not.toHaveProperty('said_back_at');
    expect(copyOf(past(1, { chat: back })).told).toMatchObject({ said_back_at: 1, picture: { game: 'play' } });
    expect(copyOf(past(1, { chat: back })).lines).toHaveLength(1);
  });

  it("has what was brought back, and never what the friend remembers", () => {
    const correction: Correction = { id: 7, source: 'situations', name: 'Word order', written: 'w', corrected: 'c', note: 'n', at: 'x' };
    const call = { ...withMine(withTheirs(startFriendChat('th', ['You have a cat.'], true), turn('a')), 'b'), earlier: [correction] };
    const copy = copyOf(past(1, { chat: call }));
    expect(copy.told).toMatchObject({ partner: 'friend', earlier: [{ id: 7, written: 'w', corrected: 'c' }] });
    expect(JSON.stringify(copy)).not.toContain('cat');
  });
});

describe('what is sent', () => {
  it('is each conversation once, and again when a correction was no mistake', () => {
    const one = past(1), two = past(2);
    const sent = withSent(NO_COPIES, one, NOW);
    expect(toSend([two, one], sent, NOW)).toEqual([two]);
    const changed = { ...one, feedback: feedback({ lines: [{ ...feedback().lines[0]!, dismissed: true }] }) };
    expect(markOf(changed)).not.toBe(markOf(one));
    expect(toSend([changed], sent, NOW)).toEqual([changed]);
  });

  it('is nothing that is on its way out', () => {
    const copies = withGone(withSent(NO_COPIES, past(1), NOW), '1');
    expect(toSend([past(1)], copies, NOW)).toEqual([]);
    expect(withoutGone(copies, '1')).toEqual(NO_COPIES);
  });

  it('is nothing the server would drop for being too old, and those it has dropped are forgotten', () => {
    const now = new Date(2027, 2, 1, 12).getTime(), old = past(now - (COPY_DAYS + 1) * DAY), recent = past(now - (COPY_DAYS - 1) * DAY);
    expect(toSend([recent, old], NO_COPIES, now)).toEqual([recent]);
    expect(Object.keys(withSent(withSent(NO_COPIES, old, old.at), recent, now).sent)).toEqual([recent.id]);
  });

  it('is kept by the server for as long as the app says', () => {
    const server = readFileSync(join(__dirname, '../../server/reader/src/franki_reader/conversation_copies.py'), 'utf8');
    expect(server).toContain(`KEPT = timedelta(days=${COPY_DAYS})`);
  });

  it('is said to be on the server only while it is', () => {
    const copies = withSent(NO_COPIES, past(1), NOW);
    expect([hasCopy(copies, past(1), NOW), hasCopy(copies, past(2), NOW), hasCopy(withClear(copies), past(1), NOW), hasCopy(copies, past(1), NOW + COPY_DAYS * DAY)]).toEqual([true, false, false, false]);
  });

  it('is read back as it was saved, and sent again when that is unreadable', () => {
    const copies = withClear(withGone(withSent(NO_COPIES, past(1), NOW), '2'));
    expect(parseCopies(JSON.parse(JSON.stringify(copies)))).toEqual(copies);
    for (const bad of [null, 'x', [], { sent: 3, gone: 'x' }, { sent: { 1: 2 }, gone: [4] }]) expect(parseCopies(bad)).toEqual(NO_COPIES);
  });
});

describe('sending', () => {
  const refusal = (status: number) => Object.assign(new Error('no'), { status });
  /** A server with what it's been asked, and a phone with what it has. */
  function phone(list: PastConversation[], start: Copies = NO_COPIES, fail: (call: string) => unknown = () => undefined) {
    const calls: string[] = [], state = { copies: start, on: true };
    const ask = async (call: string) => { calls.push(call); const e = fail(call); if (e) throw e; };
    const run = () => sendCopies({
      api: { keepConversationCopy: (id) => ask(`put ${id}`), deleteConversationCopy: (id) => ask(`delete ${id}`), deleteConversationCopies: () => ask('delete all') },
      load: async () => state.copies,
      change: async (to) => { state.copies = to(state.copies); },
      conversations: async () => list,
      on: () => state.on,
      now: NOW,
    });
    return { calls, state, run };
  }

  it('sends the ones already on the phone the first time, and nothing the next', async () => {
    const { calls, run } = phone([past(2), past(1)]);
    await run();
    await run();
    expect(calls).toEqual(['put 2', 'put 1']);
  });

  it('deletes before it sends, and with the setting off only deletes', async () => {
    const list = [past(3)];
    const on = phone(list, withGone(withSent(NO_COPIES, past(1), NOW), '1'));
    await on.run();
    expect(on.calls).toEqual(['delete 1', 'put 3']);
    const off = phone(list, withGone(NO_COPIES, '1'));
    off.state.on = false;
    await off.run();
    expect(off.calls).toEqual(['delete 1']);
  });

  it('deletes all of them, and sends them again if it was turned back on since', async () => {
    const one = past(1);
    const { calls, state, run } = phone([one], withClear(withGone(withSent(NO_COPIES, one, NOW), '5')));
    await run();
    expect(calls).toEqual(['delete all', 'put 1']);
    expect(state.copies).toEqual(withSent(NO_COPIES, one, NOW));
  });

  it('stops where the connection is lost, and goes on from there', async () => {
    let offline = true;
    const { calls, state, run } = phone([past(2), past(1)], NO_COPIES, (call) => (offline && call === 'put 1' ? new OfflineError('gone') : undefined));
    await run();
    expect(Object.keys(state.copies.sent)).toEqual(['2']);
    offline = false;
    await run();
    expect(calls).toEqual(['put 2', 'put 1', 'put 1']);
  });

  it('waits for a server that is older than copies, which has none to delete', async () => {
    const { calls, state, run } = phone([past(2), past(1)], withGone(NO_COPIES, '9'), () => refusal(404));
    await run();
    expect(calls).toEqual(['delete 9', 'put 2']);
    expect(state.copies).toEqual(NO_COPIES);
  });

  it('gives up on one the server will never take, and sends the rest', async () => {
    const { calls, run } = phone([past(2), past(1)], NO_COPIES, (call) => (call === 'put 2' ? refusal(413) : undefined));
    await run();
    await run();
    expect(calls).toEqual(['put 2', 'put 1']);
  });

  it('stops when the setting is turned off partway', async () => {
    const one = phone([past(2), past(1)], NO_COPIES, () => { one.state.on = false; });
    await one.run();
    expect(one.calls).toEqual(['put 2']);
  });
});
