import { describe, expect, it } from 'vitest';
import type { SituationFeedback, SituationTurn } from '../../../src/reader/api';
import { againFrom, carryOn, NOTHING_SINCE, wholeChat, wholeFeedback } from '../../../src/reader/carryOn';
import { answersGame, gameOf, nameOver, nameWaitedFor, readPicture, rolesIn } from '../../../src/reader/picture/games';
import { fixesOf, fixesWent, goalNow, goalsDone, makePlay, NONE, PART_LINES, playHelp, playPage, playPageSaid, playTitle, readPlay, readPlayed, SHOWN, thereMood, TOLD, withBack, withDrawn, withDrawnSince, withMarked, type Played, type RolePlay } from '../../../src/reader/picture/play';
import { playTold, readLastNight } from '../../../src/reader/picture/tellFriend';
import { canFinish, canSend, conversationOf, finishedOf, linesToCheck, mostLines, readTurn, startPictureChat, titleOf, tryAgain, withMine, withTheirs, type Chat } from '../../../src/reader/situations';
import { readChat } from '../../../src/reader/pastConversations';
import { copyOf } from '../../../src/reader/conversationCopies';
import { LEAF, pier, PLACE } from '../../support/places';

const turn = (did: unknown, more: Partial<SituationTurn> = {}) => ({ line: 'ค่ะ', english: 'Yes.', words: [], unknown: [], done: false, audio: null, game: 'play', did, ...more }) as unknown as SituationTurn;
const hers = (chat: Chat, did: Partial<Played>, more?: Partial<SituationTurn>) => withTheirs(chat, readTurn(chat, turn(did, more)));
const say = (chat: Chat, text: string, did: Partial<Played>, more?: Partial<SituationTurn>) => hers(withMine(chat, text), did, more);
const play = (chat: Chat) => chat.picture as RolePlay;
const there = (): Chat => hers(startPictureChat('th', { ...pier(), there: true as const }), { goals: [1] });
const wrong = (index: number, more: object = {}) => ({ index, verdict: 'wrong', corrected: `right ${index}`, corrected_english: `English ${index}`, note: `Note ${index}`, ...more }) as SituationFeedback['lines'][number];
const fine = (index: number) => ({ index, verdict: 'right', corrected: '', note: '' }) as unknown as SituationFeedback['lines'][number];
const feedback = (...lines: SituationFeedback['lines']): SituationFeedback => ({ lines, words: [] });
/** Two lines in the place, the second wrong, and back at the table. */
const back = (lines = [fine(1), wrong(3)]) => {
  const said = say(say(there(), 'one', { goals: [1, 2] }), 'two', { goals: [] }), got = feedback(...lines);
  const on = carryOn(said, got, 5);
  return { ...on, done: false, picture: withBack(play(said), said, got) } as Chat;
};

describe('in the place', () => {
  it('starts with who is there and the goals, and says which got done', () => {
    const start = startPictureChat('th', pier());
    expect([start.scene, start.roles?.name, gameOf(pier())]).toEqual(['At the ferry pier', 'Pim', 'play']);
    expect([playTitle(pier()), nameWaitedFor(start), playTitle(play(there())), nameWaitedFor(there())]).toEqual(['Pim', 'Pim', 'At the ferry pier', 'The ticket seller']);
    // Her first line can't have done any.
    expect(goalsDone(there(), play(there()))).toEqual([]);
    expect(goalNow(there(), play(there()))).toEqual({ at: 1, goal: PLACE.goals[0] });
    const on = say(there(), 'one', { goals: [1, 9] });
    expect([goalsDone(on, play(on)), goalNow(on, play(on))?.at]).toEqual([[1], 2]);
    const all = say(on, 'two', { goals: [3, 2] });
    expect([goalsDone(all, play(all)), goalNow(all, play(all))]).toEqual([[1, 2, 3], null]);
    expect([thereMood(there(), play(there())), thereMood(all, play(all)), thereMood(say(all, 'x', { goals: [] }), play(all))]).toEqual(['talking', 'laughing', 'talking']);
  });

  it('is sent to the server with what got done and nothing of how it looks', () => {
    const on = say(there(), 'one', { goals: [1] }), sent = conversationOf(on, 'khrap');
    expect(sent.picture).toMatchObject({ game: 'play', things: 3, play: { part: 'there', done: [1], goals: PLACE.goals, who: PLACE.who } });
    expect(JSON.stringify(sent)).not.toMatch(/stage|drawings|#56a04c/);
    expect(sent.lines).toHaveLength(3);
    expect(rolesIn(pier(), 'th').them).toBe('their Thai tutor');
  });

  it('can have a goal put right, until a line is gone back to', () => {
    const on = say(there(), 'one', { goals: [1] });
    const marked = withMarked(on, withMarked(on, play(on), 3), 1);
    expect(goalsDone(on, marked)).toEqual([3]);
    expect(play(tryAgain({ ...on, picture: marked }, 1, null)!).marked).toBeUndefined();
  });

  it('refuses a server that does not know it', () => {
    expect(answersGame(pier(), { did: { goals: [] }, game: 'play' })).toBe(true);
    expect(answersGame(pier(), { did: { goals: [] } })).toBe(false);
  });
});

describe('going over it', () => {
  it('takes up to three lines, the wrong ones before the nearly right, in the order they were said', () => {
    let chat = there();
    for (const t of ['a', 'b', 'c', 'd', 'e']) chat = say(chat, t, { goals: [] });
    const almost = { verdict: 'almost' as never };
    const got = feedback(wrong(1, almost), wrong(3), wrong(5, { dismissed: true }), wrong(7), wrong(9, almost));
    expect(fixesOf(chat, got).map((f) => f.said)).toEqual(['a', 'b', 'd']);
    expect(fixesOf(chat, feedback(wrong(3, { only_misheard: true }), fine(1)))).toEqual([]);
    expect(fixesOf(chat, got)[1]).toEqual({ said: 'b', right: 'right 3', english: 'English 3', note: 'Note 3' });
  });

  it('sends only what is said at the table, with where it has got to', () => {
    const chat = back(), first = conversationOf(chat);
    expect(first.lines).toEqual([]);
    expect(first.check_from).toBeUndefined();
    expect(first.picture).toMatchObject({ play: { part: 'table', done: [1, 2], fixes: [{ said: 'two', right: 'right 3', english: 'English 3' }], at: 0, help: NONE, tries: 0 } });
    expect(JSON.stringify(first)).not.toContain('Note 3');
    const on = say(hers(chat, { heard: 'start', at: 0 }), 'again', { heard: 'almost', at: 0, help: 1, tries: 0 });
    expect(conversationOf(on).lines.map((l) => l.text)).toEqual(['ค่ะ', 'again', 'ค่ะ']);
    expect(conversationOf(on).picture).toMatchObject({ play: { help: 1 } });
    // What the server keeps of it is all of it.
    expect(copyOf({ id: '1', at: 1, handsFree: false, chat: on, feedback: feedback() }).lines).toHaveLength(8);
  });

  it('gives help a step at a time on the pad', () => {
    const chat = hers(back(), { heard: 'start', at: 0 }, { pad: PAD });
    expect([playPage(chat, play(chat)), playHelp(chat, play(chat))?.label]).toEqual([{ page: 'fix', words: PAD }, 'Give me a hint']);
    const shown = say(chat, 'x', { heard: 'hint', at: 0, help: SHOWN });
    expect(playPage(shown, play(shown))).toMatchObject({ page: 'fix', note: 'Note 3' });
    expect(playHelp(shown, play(shown))?.label).toBe('Just tell me');
    const told = say(shown, 'x', { heard: 'hint', at: 0, help: TOLD });
    expect([playPage(told, play(told)), playHelp(told, play(told))]).toMatchObject([{ page: 'fix', told: true }, null]);
    expect(playPageSaid(playPage(told, play(told)), play(told))).toBe("On the notepad: How it's said: two.");
    const over = say(told, 'x', { heard: 'right', at: 1, how: 'help' }, { done: true });
    expect([playPage(over, play(over)), playHelp(over, play(over)), over.done]).toMatchObject([{ page: 'over', how: 'help' }, null, true]);
    expect(fixesWent(over, play(over)).map((f) => f.how)).toEqual(['help']);
  });

  it('has nothing to fix when it all went right', () => {
    const chat = hers(back([fine(1), fine(3)]), { heard: 'start', at: 0 }, { done: true });
    expect(playPage(chat, play(chat))).toMatchObject({ page: 'over', none: true });
  });

  it('has no feedback of its own, and ends with the feedback there was', () => {
    const chat = say(hers(back(), { heard: 'start', at: 0 }), 'x', { heard: 'right', at: 1, how: 'own' });
    expect([...linesToCheck(chat).keys()]).toEqual([]);
    expect(canFinish(chat)).toBe(true);
    expect(wholeFeedback(chat, NOTHING_SINCE).lines.map((l) => l.index)).toEqual([1, 3]);
    expect([...linesToCheck(wholeChat(chat)).keys()]).toEqual([1, 3]);
  });

  it('leaves off when a line in the place is gone back to, and the lines since are checked', () => {
    const chat = say(hers(back(), { heard: 'start', at: 0 }), 'x', { heard: 'right', at: 1, how: 'own' });
    const again = tryAgain(chat, 3, null)!;
    expect([play(again).back, play(again).there, again.checkFrom]).toEqual([undefined, true, 3]);
    expect(finishedOf(again, false).check_from).toBe(3);
    // One at the table is only said again.
    expect(play(tryAgain(chat, 6, null)!).back?.at).toBe(5);
  });

  it('can say one at the table again from How it went, with the feedback on the place kept', () => {
    const over = say(hers(back(), { heard: 'start', at: 0 }), 'x', { heard: 'right', at: 1, how: 'own' }), all = wholeFeedback(over, NOTHING_SINCE);
    const again = againFrom(wholeChat(over), 6, all, 9)!;
    expect([play(again).back?.at, again.soFar?.at, again.lines.length]).toEqual([5, 9, 6]);
    expect(wholeFeedback(again, NOTHING_SINCE).lines.map((l) => l.index)).toEqual([1, 3]);
    expect(againFrom(over, 3, all, 9)).toEqual(tryAgain(over, 3, all));
  });

  it('has room of its own for the lines there', () => {
    const chat = back();
    expect([mostLines(there()), mostLines(chat)]).toEqual([PART_LINES, 5 + PART_LINES]);
    expect(canSend(hers(chat, { heard: 'start' }), 'x')).toBe(true);
    expect([nameOver(hers(chat, { heard: 'start' }), 0), nameOver(hers(chat, { heard: 'start' }), 5)]).toEqual(['The ticket seller', 'Pim']);
  });
});

const PAD = [{ text: 'two', status: 'known', gloss: 'two', stretch: false, deck: true, grammar: null }] as never;

describe('kept', () => {
  it('comes back as it was', () => {
    const chat = say(hers(back(), { heard: 'start', at: 0 }, { pad: PAD }), 'x', { heard: 'almost', at: 0, help: 1 });
    const read = readChat(JSON.parse(JSON.stringify(chat)))!;
    expect(read.picture).toEqual(chat.picture);
    expect(playPage(read, play(read))).toEqual(playPage(chat, play(chat)));
    expect(titleOf(read)).toBe('At the ferry pier');
  });

  it('is nothing when it cannot be read whole', () => {
    expect(readPicture({ ...pier(), goals: [] })).toBeUndefined();
    expect(readPlay({ ...pier(), back: { at: 'x' } })).toBeUndefined();
    expect(readPlay(null)).toBeUndefined();
    expect(makePlay(' ', PLACE)).toBeUndefined();
    expect(readPlayed({ goals: 'x', heard: 'what', at: 40, help: 9, how: 'maybe' })).toEqual({ goals: [], at: 3, help: 2, tries: 0 });
  });

  it('takes in the drawings that came, and stops asking for the one that did not', () => {
    const p = withDrawn({ ...pier(), toDraw: [{ name: 'ferry', what: 'x' }, { name: 'gull', what: 'x' }] }, { ferry: LEAF, other: LEAF }, ['ferry', 'gull']);
    expect(withDrawnSince({ picture: pier() }, { picture: p }).picture).toEqual(p);
    expect(withDrawnSince({ picture: undefined }, { picture: p })).toEqual({ picture: undefined });
    expect([p.made, p.toDraw, Object.keys(p.drawings).sort()]).toEqual([['ferry'], [], ['clock', 'ferry', 'ticket']]);
  });
});

it('is told to the friend as somewhere they went', () => {
  const on = say(there(), 'one', { goals: [1] }), told = playTold(on, play(on));
  expect(told.facts).toEqual(['The place was: At the ferry pier. Their tutor, Pim, played the ticket seller.', 'They got this done: Find out when the next boat is.', "They didn't get this done: Buy two tickets; Ask where to put your bags."]);
  expect(readLastNight(told)).toEqual(told);
});
