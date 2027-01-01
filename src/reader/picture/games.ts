// The Situations with a picture: three games with the language's friend, telling them what's in one (picture.ts), saying where
// things go (moving.ts) and finding what's different (differing.ts), and the stalls to buy something at (selling.ts).
// Everything that treats them alike asks here which is which. Pure, so it's tested.
import type { Language, SituationRoles } from '../api';
import { FRIENDS, friendRoles } from '../justTalk';
import type { Chat } from '../situations';
import { differingAnswer, differingSent, foundBy, readDiffering, type Differences } from './differing';
import { movingAnswer, movingSent, readMoving, roomNow, type MovingDay } from './moving';
import { drawingOf, pictureAnswer, pictureScene, pictureSent, readTold, type Placed, type ToldPicture } from './picture';
import { isStallPoint, readSelling, saleNow, seenAt, sellingAnswer, sellingSent, type AtStall, type Selling } from './selling';
import { isStall, STALL_IDS, STALLS, type Point, type StallId } from './stalls';
import { isThing, type ThingId } from './things';

/** What a chat keeps of its picture. */
export type ChatPicture = ToldPicture | MovingDay | Differences | Selling;

/** The games with the language's friend, and every one there is to pick: each stall is one. */
export type FriendGame = 'tell' | 'move' | 'differ';
export type Game = FriendGame | StallId;
export const FRIEND_GAMES: readonly FriendGame[] = ['tell', 'move', 'differ'];
export const GAMES: readonly Game[] = [...FRIEND_GAMES, ...STALL_IDS];
export const gameOf = (picture: ChatPicture): Game => (picture.game === 'shop' ? picture.stall : picture.game ?? 'tell');

/** Its name in Situations and in Past conversations. */
export const gameTitle = (game: Game, language: Language): string => (isStall(game) ? STALLS[game].title : game === 'tell' ? pictureScene(language) : game === 'move' ? 'Moving day' : 'Spot the difference');

/** What happens in it, under its name in Situations' list (the stalls are tiles there, with no room for it) and in Today's plan. */
export function gameAbout(game: Game, language: Language): string {
  const { name, gender } = FRIENDS[language];
  switch (game) {
    case 'tell': return `You get a picture. ${name} draws it from what you say.`;
    case 'move': return `You say what goes where, and ${name} carries it in.`;
    case 'differ': return `Ask ${name} about ${gender === 'female' ? 'her' : 'his'} picture to find what isn't the same.`;
    case 'noodles': return 'Order noodles and something to drink.';
    case 'clothes': return 'Buy something to wear. You can ask for a lower price.';
    case 'fruit': return 'Buy fruit by the piece, the kilo or the bunch.';
  }
}

/** Who the learner talks with: the friend, or a stall's seller, whose name nobody gives and who is the woman in the drawing. */
export const rolesIn = (picture: ChatPicture, language: Language): SituationRoles => (picture.game === 'shop' ? { you: 'a customer', them: `the seller at ${STALLS[picture.stall].place}`, name: 'The seller', gender: 'female' } : friendRoles(language));

type Lines = Pick<Chat, 'lines'>;

/** What a turn is sent of it: only what the friend may know. */
export const sentOf = (chat: Lines, picture: ChatPicture) => ({
  game: picture.game ?? 'tell' as const, again: false, cat: false,
  ...(picture.game === 'shop' ? sellingSent(chat, picture) : picture.game === 'move' ? movingSent(chat, picture) : picture.game === 'differ' ? differingSent(chat, picture) : pictureSent(picture, drawingOf(chat))),
});

/** What the feedback is sent besides. */
export const answerOf = (chat: Lines, picture: ChatPicture) =>
  (picture.game === 'shop' ? sellingAnswer(chat, picture) : picture.game === 'move' ? movingAnswer(chat, picture) : picture.game === 'differ' ? differingAnswer(chat, picture) : pictureAnswer(picture, drawingOf(chat)));

/** Whether a turn is a server's that knows the game: it says what its line did, and for the later ones which game it took it for. */
export const answersGame = (picture: ChatPicture, turn: { draw?: unknown; did?: unknown; game?: string }): boolean => !!(picture.game === 'shop' ? turn.did : turn.draw) && (!picture.game || turn.game === picture.game);

/** The picture for a conversation gone back to `lines`: what was found by an answer taken out isn't found anymore. */
export const pictureAt = (picture: ChatPicture, lines: Chat['lines']): ChatPicture => (picture.game === 'differ' ? { ...picture, found: foundBy({ lines }, picture) } : picture);

/** Something in a picture as the learner sees it, or saw it with only these lines said. */
export type Seen = Placed | AtStall;
export function inPicture(chat: Pick<Chat, 'lines' | 'picture'>, point: Point): Seen {
  const { picture } = chat;
  if (picture?.game === 'shop') return isStallPoint(point) ? seenAt(saleNow(chat, picture), picture.stall, point) : { ware: STALLS[picture.stall].wares[0]! };
  const thing = point as ThingId;
  const seen = !picture ? [] : picture.game === 'move' ? [...roomNow(chat, picture), ...picture.carried] : picture.things;
  return seen.find((p) => p.thing === thing) ?? { thing };
}

/** Whether a saved line's `about` is something this picture can have. */
export const isPoint = (picture: ChatPicture | undefined, v: unknown): v is Point => (picture?.game === 'shop' ? isStallPoint(v) : isThing(v));

/** A saved picture, or undefined when it isn't one. */
export function readPicture(v: unknown): ChatPicture | undefined {
  const game = (v as { game?: unknown } | null | undefined)?.game;
  return game === undefined ? readTold(v) : game === 'shop' ? readSelling(v) : game === 'move' ? readMoving(v) : game === 'differ' ? readDiffering(v) : undefined;
}
