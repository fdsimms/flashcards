import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../../src/reader/api';
import { parsePastConversations, pastConversation } from '../../../src/reader/pastConversations';
import type { Differences } from '../../../src/reader/picture/differing';
import { answersGame, GAMES, gameOf, gameTitle, inPicture, readPicture, sentOf, type ChatPicture } from '../../../src/reader/picture/games';
import type { MovingDay } from '../../../src/reader/picture/moving';
import type { Change } from '../../../src/reader/picture/picture';
import { conversationOf, finishedOf, readTurn, startPictureChat, tryAgain, withMine, withTheirs } from '../../../src/reader/situations';

const TOLD: ChatPicture = { things: [{ thing: 'cat', state: 'sleeping' }] };
const MOVE: MovingDay = { game: 'move', things: [{ thing: 'bed' }, { thing: 'basket' }], carried: [{ thing: 'shoes', color: 'red' }, { thing: 'hat' }], cat: 1 };
const DIFFER: Differences = { game: 'differ', things: [{ thing: 'cat', state: 'sleeping' }], theirs: [{ thing: 'cat', state: 'sitting' }], found: ['cat'] };
const turn = (draw?: Change[], game?: string): SituationTurn => ({ line: 'x', english: '', words: [], unknown: [], done: false, audio: null, ...(draw ? { draw } : {}), ...(game ? { game } : {}) });

describe('a game with a picture', () => {
  it('is told apart by its picture, and an older one is one being described', () => {
    expect([TOLD, MOVE, DIFFER].map(gameOf)).toEqual(GAMES);
    expect(GAMES.map((g) => gameTitle(g, 'th'))).toEqual(['Tell Mali what you see', 'Moving day', 'Spot the difference']);
    expect(GAMES.map((g, i) => startPictureChat('es', [TOLD, MOVE, DIFFER][i]!).scene)).toEqual(['Tell Diego what you see', 'Moving day', 'Spot the difference']);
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
    expect(finishedOf(startPictureChat('th', { ...DIFFER, found: [] })).picture).toMatchObject({ game: 'differ', shows: ['The cat is sitting.'], off: ['The cat is sitting.'] });
  });

  it('shows a thing as it looks there', () => {
    const chat = withTheirs(startPictureChat('th', MOVE), turn([{ thing: 'cat', place: 'on', of: 'bed', state: 'sleeping' }], 'move'));
    expect(inPicture(chat, 'shoes')).toEqual({ thing: 'shoes', color: 'red' });
    expect(inPicture(chat, 'cat').state).toBe('sleeping');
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
});
