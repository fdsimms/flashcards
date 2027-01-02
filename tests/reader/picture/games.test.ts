import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../../src/reader/api';
import { parsePastConversations, pastConversation } from '../../../src/reader/pastConversations';
import type { Differences } from '../../../src/reader/picture/differing';
import { answersGame, FRIEND_GAMES, gameAbout, gameOf, gameTitle, GAMES, inPicture, isPoint, nameOver, nameWaitedFor, readPicture, seenSaid, sentOf, type ChatPicture } from '../../../src/reader/picture/games';
import type { MovingDay } from '../../../src/reader/picture/moving';
import type { Change } from '../../../src/reader/picture/picture';
import type { Met } from '../../../src/reader/picture/meeting';
import { withCaught } from '../../../src/reader/picture/orders';
import { BAR_SAMPLE } from '../../../src/reader/picture/samples';
import { makeStall } from '../../../src/reader/picture/selling';
import { STALL_IDS } from '../../../src/reader/picture/stalls';
import type { Meeting } from '../../../src/reader/picture/strangers';
import { answered, canSend, conversationOf, finishedOf, gettingLong, readTurn, startPictureChat, titleOf, tryAgain, withMine, withTheirs } from '../../../src/reader/situations';

const TOLD: ChatPicture = { things: [{ thing: 'cat', state: 'sleeping' }] };
const MOVE: MovingDay = { game: 'move', things: [{ thing: 'bed' }, { thing: 'basket' }], carried: [{ thing: 'shoes', color: 'red' }, { thing: 'hat' }], cat: 1 };
const DIFFER: Differences = { game: 'differ', things: [{ thing: 'cat', state: 'sleeping' }], theirs: [{ thing: 'cat', state: 'sitting' }], found: ['cat'] };
const turn = (draw?: Change[], game?: string): SituationTurn => ({ line: 'x', english: '', words: [], unknown: [], done: false, audio: null, ...(draw ? { draw } : {}), ...(game ? { game } : {}) });

describe('a game with a picture', () => {
  it('is told apart by its picture, and an older one is one being described', () => {
    expect([TOLD, MOVE, DIFFER].map(gameOf)).toEqual(FRIEND_GAMES);
    expect(FRIEND_GAMES.map((g) => gameTitle(g, 'th'))).toEqual(['Tell Mali what you see', 'Moving day', 'Spot the difference']);
    expect(FRIEND_GAMES.map((g, i) => startPictureChat('es', [TOLD, MOVE, DIFFER][i]!).scene)).toEqual(['Tell Diego what you see', 'Moving day', 'Spot the difference']);
  });

  it('is refused from a server that takes it for something else', () => {
    expect(answersGame(TOLD, { draw: [] })).toBe(true);
    expect(answersGame(TOLD, {})).toBe(false);
    for (const picture of [MOVE, DIFFER]) {
      expect(answersGame(picture, { draw: [] })).toBe(false);
      expect(answersGame(picture, { draw: [], game: picture.game })).toBe(true);
      expect(() => readTurn({ picture }, turn([]))).toThrow();
    }
  });

  it("sends the learner's own picture in neither of the two where the friend can't see it", () => {
    for (const picture of [TOLD, DIFFER]) expect(JSON.stringify(sentOf({ lines: [] }, picture))).not.toContain('sleeping');
    expect(conversationOf(startPictureChat('th', MOVE)).picture).toMatchObject({ game: 'move', things: 2, cat: false });
  });

  it('goes with the feedback with what could have been said', () => {
    expect(finishedOf(startPictureChat('th', { ...DIFFER, found: [] }), false).picture).toMatchObject({ game: 'differ', shows: ['The cat is sitting.'], off: ['The cat is sitting.'] });
  });

  it('shows a thing as it looks there', () => {
    const chat = withTheirs(startPictureChat('th', MOVE), turn([{ thing: 'cat', place: 'on', of: 'bed', state: 'sleeping' }], 'move'));
    expect(inPicture(chat, 'shoes')).toEqual({ thing: 'shoes', color: 'red' });
    expect(inPicture(chat, 'cat')).toMatchObject({ state: 'sleeping' });
    expect(inPicture(chat, 'gift')).toEqual({ thing: 'gift' });
    expect(inPicture({ lines: [] }, 'cat')).toEqual({ thing: 'cat' });
  });

  it('takes back what was found when the answer is taken out', () => {
    let chat = withTheirs(startPictureChat('th', { ...DIFFER, found: [] }), turn([], 'differ'));
    chat = withTheirs(withMine(chat, 'แมวนอนไหม'), turn([{ thing: 'cat', state: 'sitting' }], 'differ'));
    chat = { ...chat, done: true, picture: DIFFER };
    const back = tryAgain(chat, 1, null)!;
    expect(back.picture).toEqual({ ...DIFFER, found: [] });
    expect(back.done).toBe(false);
  });

  it('is read back from Past conversations, and a kind this app has never heard of leaves the conversation out', () => {
    for (const picture of [TOLD, MOVE, DIFFER]) {
      const chat = withMine(withTheirs(startPictureChat('th', picture), turn([], gameOf(picture))), 'x');
      const [read] = parsePastConversations(JSON.parse(JSON.stringify([pastConversation(chat, { lines: [], words: [] }, false, 5)])));
      expect(read?.chat.picture).toEqual(picture);
    }
    expect(readPicture({ ...MOVE, game: 'bake' })).toBeUndefined();
  });

  it('is with a seller at each stall, who needs a server that knows what a stall is', () => {
    const chats = STALL_IDS.map((s) => startPictureChat('th', makeStall(s, 'th')));
    expect(chats.map((c) => [gameOf(c.picture!), c.scene])).toEqual([['noodles', 'Street food'], ['clothes', 'Clothes stall'], ['fruit', 'Fruit stall']]);
    const [shop] = chats as [ReturnType<typeof startPictureChat>];
    expect(shop.roles).toEqual({ you: 'a customer', them: 'the seller at a street food stall that sells noodles', name: 'The seller', gender: 'female' });
    expect(GAMES).toEqual([...FRIEND_GAMES, 'meet', ...STALL_IDS, 'lesson', 'play', 'drill']);
    expect(conversationOf(shop).picture).toMatchObject({ game: 'shop', things: 6, stall: { place: 'a street food stall that sells noodles', order: [] } });
    expect(finishedOf(shop, false).picture).toMatchObject({ game: 'shop', shows: [], off: [] });
    const did = { order: [{ thing: 'shrimp' as const }, { thing: 'sofa' }], lowered: [] };
    expect(() => readTurn(shop, turn([], 'shop'))).toThrow();
    expect(() => readTurn(shop, { ...turn(), did } as SituationTurn)).toThrow();
    const said = readTurn(shop, { ...turn(undefined, 'shop'), did } as SituationTurn);
    expect(said.did).toEqual({ order: [{ thing: 'shrimp' }], lowered: [] });
    const chat = withMine(withTheirs(shop, said), 'เอาอันนี้ครับ', 'shrimp');
    expect(inPicture(chat, 'shrimp')).toEqual({ ware: 'shrimp' });
    const [read] = parsePastConversations(JSON.parse(JSON.stringify([pastConversation(chat, { lines: [], words: [] }, false, 5)])));
    expect(read?.chat).toMatchObject({ picture: shop.picture, lines: [{ turn: { did: said.did } }, { about: 'shrimp' }] });
  });

  describe('at the bar', () => {
    const PLOY: Meeting = { ...BAR_SAMPLE, language: 'th' };
    /** A line of theirs as the server sends it: what it did is `did`. */
    const sent = (did: Partial<Met>, line = 'ค่ะ') => ({ ...turn(undefined, 'meet'), line, did: { who: 'stranger', told: [], heard: [], mood: 'talking', ...did } }) as unknown as SituationTurn;
    const start = startPictureChat('th', PLOY);
    const said = (chat: typeof start, did: Partial<Met>) => withTheirs(chat, readTurn(chat, sent(did)));

    it('is a conversation between two people who have never met', () => {
      expect([gameOf(PLOY), gameTitle('meet', 'th'), start.scene, gameAbout('meet', 'pl')]).toEqual(['meet', 'Meet someone at the bar', 'At the bar', 'Get to know someone over a drink.']);
      expect(start.roles).toMatchObject({ name: 'Ploy', gender: 'female' });
      expect([titleOf(start), titleOf(said(start, { told: ['name'] }))]).toEqual(['At the bar', 'At the bar with Ploy']);
    });

    it('reads what each line did, and is refused from a server that has never heard of it', () => {
      const first = readTurn(start, sent({ told: ['from'], mood: 'laughing' }));
      expect(first.met).toMatchObject({ who: 'stranger', told: ['from'], mood: 'laughing' });
      expect(first.did).toBeUndefined();
      expect(() => readTurn(start, turn(undefined, 'meet'))).toThrow();
      expect(() => readTurn(start, turn([]))).toThrow();
    });

    it('with somebody met before, needs a server that knows they can come back', () => {
      const again: Meeting = { ...PLOY, work: 'teacher', back: { at: 0, times: 1, wait: 0, was: { work: 'nurse' }, heard: [] } };
      const back = startPictureChat('th', again);
      expect(back.roles?.them).toBe('someone they met at the bar before');
      expect(() => readTurn(back, sent({ told: ['from'] }))).toThrow();
      expect(readTurn(back, sent({ told: ['from'], recalled: [{ fact: 'from', what: 'Chiang Mai', right: true }] })).met?.recalled).toEqual([{ fact: 'from', what: 'Chiang Mai', right: true }]);
    });

    it('names whoever said each line, and the friend in a conversation from when they walked in', () => {
      let chat = said(start, {});
      expect([nameOver(chat, 0), nameWaitedFor(chat)]).toEqual(['Stranger', 'The stranger']);
      chat = said(withMine(chat, 'ชื่ออะไรครับ'), { told: ['name'] });
      expect([nameOver(chat, 0), nameWaitedFor(chat)]).toEqual(['Ploy', 'Ploy']);
      chat = said(chat, { who: 'friend' });
      expect(nameOver(chat, 3)).toBe('Mali');
      expect(nameOver(startPictureChat('th', MOVE), 0)).toBe('Mali');
      expect(conversationOf(chat).lines.map((l) => !!l.friend)).toEqual([false, false, false, true]);
    });

    it('can go on for twice as long as another conversation', () => {
      const long = (chat: typeof start, lines: number) => Array.from({ length: lines / 2 }).reduce<typeof start>((c) => withMine(withTheirs(c, turn()), 'ครับ'), chat);
      const theirs = (chat: typeof start) => withTheirs(chat, turn());
      expect(canSend(theirs(long(startPictureChat('th', MOVE), 40)), 'ครับ')).toBe(false);
      expect([canSend(theirs(long(start, 40)), 'ครับ'), gettingLong(long(start, 40))]).toEqual([true, false]);
      expect([canSend(theirs(long(start, 78)), 'ครับ'), canSend(theirs(long(start, 80)), 'ครับ'), gettingLong(long(start, 76))]).toEqual([false, false, true]);
    });

    it('has what was pointed at on the menu beside the line, and says it aloud', () => {
      const chat = withMine(said(start, { order: [] }), 'ขออันนี้ครับ', 'fish');
      expect(inPicture(chat, 'fish')).toEqual({ food: 'fish' });
      expect([seenSaid({ food: 'fish' }), seenSaid({ ware: 'shrimp' }), seenSaid({ thing: 'cat' })]).toEqual(['Pointing at the grilled fish', 'Pointing at the shrimp', 'About the cat']);
      expect([isPoint(PLOY, 'fish'), isPoint(PLOY, 'mango'), isPoint({ ...PLOY, menu: undefined }, 'fish')]).toEqual([true, false, false]);
    });

    it('has a glass beside the line as what was in it then, and whose it was', () => {
      const first = withMine(said(start, { order: [] }), 'ขออีกแก้วครับ', 'glass:stranger');
      const chat = withMine(said(first, { who: 'stranger', told: ['name'], order: [{ thing: 'fish', count: 1, for: [] }] }), 'อร่อยไหมครับ', 'glass:stranger');
      expect([1, 3].map((i) => inPicture({ ...chat, lines: chat.lines.slice(0, i) }, 'glass:stranger'))).toEqual([{ food: 'soda', whose: 'her' }, { food: 'soda', whose: "Ploy's" }]);
      expect(inPicture(chat, 'glass:learner')).toEqual({ food: 'limeSoda', whose: 'your' });
      expect([seenSaid({ food: 'limeSoda', whose: 'your' }), seenSaid({ food: 'soda', whose: "Ploy's" })]).toEqual(['Pointing at your lime soda', "Pointing at Ploy's orange soda"]);
      // Sent as the drink, which a server older than glasses that can be picked knows, and whose it is.
      expect(conversationOf(chat).lines[3]).toEqual({ speaker: 'you', text: 'อร่อยไหมครับ', about: 'soda', glass: 'stranger' });
      expect(['glass:stranger', 'limeSoda', 'glass:waiter'].map((p) => isPoint(PLOY, p))).toEqual([true, true, false]);
      expect(isPoint({ ...PLOY, menu: undefined }, 'glass:learner')).toBe(false);
    });

    it("isn't over while the waiter's amount is still to be picked out, whatever Claude says", () => {
      const over = (did: Partial<Met>) => readTurn(start, { ...sent({ order: [], ...did }), done: true }).done;
      expect([over({}), over({ who: 'waiter', bill: true })]).toEqual([true, false]);
      const bill = said(said(start, {}), { who: 'waiter', order: [], bill: true }), caught = withCaught(bill, 1, 180);
      expect([answered(bill, 1), answered(caught, 1), answered(caught, 0)]).toEqual([false, true, false]);
    });

    it('is read back from Past conversations with who it was', () => {
      const chat = withMine(said(start, { told: ['name', 'work'] }), 'ครับ');
      const [read] = parsePastConversations(JSON.parse(JSON.stringify([pastConversation(chat, { lines: [], words: [] }, false, 5)])));
      expect(read?.chat).toMatchObject({ picture: PLOY, lines: [{ turn: { met: { told: ['name', 'work'] } } }, { text: 'ครับ' }] });
      expect(readPicture({ ...PLOY, face: 'nobody' })).toBeUndefined();
    });
  });
});
