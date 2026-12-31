// The Situations with a picture, each a game with the language's friend: telling them what's in one (picture.ts), saying where
// things go (moving.ts) and finding what's different (differing.ts). Everything that treats them alike asks here which is
// which. Pure, so it's tested.
import type { Language } from '../api';
import type { Chat } from '../situations';
import { differingAnswer, differingSent, foundBy, readDiffering, type Differences } from './differing';
import { movingAnswer, movingSent, readMoving, roomNow, type MovingDay } from './moving';
import { drawingOf, pictureAnswer, pictureScene, pictureSent, readTold, type Placed, type ToldPicture } from './picture';
import type { ThingId } from './things';

/** What a chat keeps of its picture. */
export type ChatPicture = ToldPicture | MovingDay | Differences;

/** Which game, as the server names it too. */
export type Game = 'tell' | 'move' | 'differ';
export const GAMES: readonly Game[] = ['tell', 'move', 'differ'];
export const gameOf = (picture: Pick<ChatPicture, 'game'>): Game => picture.game ?? 'tell';

/** Its name in Situations and in Past conversations. */
export const gameTitle = (game: Game, language: Language): string => (game === 'tell' ? pictureScene(language) : game === 'move' ? 'Moving day' : 'Spot the difference');

type Lines = Pick<Chat, 'lines'>;

/** What a turn is sent of it: only what the friend may know. */
export const sentOf = (chat: Lines, picture: ChatPicture) => ({
  game: gameOf(picture), again: false, cat: false,
  ...(picture.game === 'move' ? movingSent(chat, picture) : picture.game === 'differ' ? differingSent(chat, picture) : pictureSent(picture, drawingOf(chat))),
});

/** What the feedback is sent besides. */
export const answerOf = (chat: Lines, picture: ChatPicture) =>
  (picture.game === 'move' ? movingAnswer(chat, picture) : picture.game === 'differ' ? differingAnswer(chat, picture) : pictureAnswer(picture, drawingOf(chat)));

/** Whether a turn is a server's that knows the game: it says what its line did, and for the later ones which game it took it for. */
export const answersGame = (picture: ChatPicture, turn: { draw?: unknown; game?: string }): boolean => !!turn.draw && (!picture.game || turn.game === picture.game);

/** The picture for a conversation gone back to `lines`: what was found by an answer taken out isn't found anymore. */
export const pictureAt = (picture: ChatPicture, lines: Chat['lines']): ChatPicture => (picture.game === 'differ' ? { ...picture, found: foundBy({ lines }, picture) } : picture);

/** A thing as the learner sees it. */
export function inPicture(chat: Pick<Chat, 'lines' | 'picture'>, thing: ThingId): Placed {
  const { picture } = chat;
  const seen = !picture ? [] : picture.game === 'move' ? [...roomNow(chat, picture), ...picture.carried] : picture.things;
  return seen.find((p) => p.thing === thing) ?? { thing };
}

/** A saved picture, or undefined when it isn't one. */
export function readPicture(v: unknown): ChatPicture | undefined {
  const game = (v as { game?: unknown } | null | undefined)?.game;
  return game === undefined ? readTold(v) : game === 'move' ? readMoving(v) : game === 'differ' ? readDiffering(v) : undefined;
}
