// The Situations with a picture: three games with the language's friend, telling them what's in one (picture.ts), saying where
// things go (moving.ts) and finding what's different (differing.ts), someone to meet at the bar (meeting.ts), the stalls
// to buy something at (selling.ts), and with a tutor a lesson (lesson.ts), a role-play anywhere (play.ts) and a drill (drill.ts).
// Everything that treats them alike asks here which is which. Pure, so it's tested.
import type { Language, SituationRoles } from '../api';
import { FRIENDS, friendRoles } from '../justTalk';
import type { Chat } from '../situations';
import { differingAnswer, differingSent, foundBy, readDiffering, type Differences } from './differing';
import { FOODS, type FoodId } from './foods';
import { LESSON_LINES, LESSON_TITLE, lessonSent, readTutoring, TUTOR, type Tutoring } from './lesson';
import { DRILL_LINES, drillSent, readDrill, type Drill } from './drill';
import { eveningOf, inGlass, MEETING_LINES, meetingAnswer, meetingSent, nameAbove, whoAnswers } from './meeting';
import { movingAnswer, movingSent, readMoving, roomNow, type MovingDay } from './moving';
import { guestAt, onOffer, type Guest } from './orders';
import { playAt, playLines, playName, playSent, readPlay, type RolePlay } from './play';
import { drawingOf, pictureAnswer, pictureScene, pictureSent, readTold, type Placed, type ToldPicture } from './picture';
import { isStallPoint, nameAt, readSelling, saleNow, seenAt, sellingAnswer, sellingSent, type AtStall, type Selling } from './selling';
import { isStall, STALL_IDS, STALLS, type Point, type StallId } from './stalls';
import { PEOPLE, readStranger, type Meeting } from './strangers';
import { asWorn, isThing, isWorn, wordFor, type Garment, type ThingId } from './things';

/** What a chat keeps of its picture. */
export type ChatPicture = ToldPicture | MovingDay | Differences | Selling | Meeting | Tutoring | RolePlay | Drill;

/** The games with the language's friend, and every one there is to pick, as Situations lists them: the bar is one, each stall, and the ones with a tutor. */
export type FriendGame = 'tell' | 'move' | 'differ';
export type TutorGame = 'lesson' | 'play' | 'drill';
export type Game = FriendGame | 'meet' | StallId | TutorGame;
export const FRIEND_GAMES: readonly FriendGame[] = ['tell', 'move', 'differ'];
export const GAMES: readonly Game[] = [...FRIEND_GAMES, 'meet', ...STALL_IDS, 'lesson', 'play', 'drill'];
export const isTutorGame = (game: Game): game is TutorGame => game === 'lesson' || game === 'play' || game === 'drill';
/** The ones there are in a language: there's a tutor in one so far (lesson.ts). */
export const gamesIn = (language: Language): readonly Game[] => (language === 'th' ? GAMES : GAMES.filter((g) => !isTutorGame(g)));
export const gameOf = (picture: ChatPicture): Game => (picture.game === 'shop' ? picture.stall : picture.game ?? 'tell');

/** Its name in Situations. */
export const gameTitle = (game: Game, language: Language): string => (isStall(game) ? STALLS[game].title : game === 'tell' ? pictureScene(language) : game === 'meet' ? 'Meet someone at the bar' : game === 'lesson' ? LESSON_TITLE : game === 'play' ? `Go somewhere with ${TUTOR.name}` : game === 'drill' ? 'Drill something' : game === 'move' ? 'Moving day' : 'Spot the difference');
/** What its conversation is called, over it while it goes on. */
export const sceneOf = (picture: ChatPicture, language: Language): string => (picture.game === 'meet' ? 'At the bar' : picture.game === 'lesson' ? 'Lesson' : picture.game === 'play' ? picture.title : picture.game === 'drill' ? 'Drill' : gameTitle(gameOf(picture), language));
/** And in Past conversations, where there are several to tell apart. A name that never came up isn't given away there either. */
export const pastTitle = ({ lines, scene }: Pick<Chat, 'lines' | 'scene'>, picture: ChatPicture): string => (picture.game === 'meet' && eveningOf({ lines }, picture).known.has('name') ? `At the bar with ${picture.name}` : picture.game === 'lesson' ? LESSON_TITLE : picture.game === 'drill' ? `Drill: ${picture.word}` : scene);
/** The most lines its conversation can have, where that's more than the others'. */
export const linesIn = (picture: ChatPicture | undefined): number | undefined => (picture?.game === 'meet' ? MEETING_LINES : picture?.game === 'lesson' ? LESSON_LINES : picture?.game === 'play' ? playLines(picture) : picture?.game === 'drill' ? DRILL_LINES : undefined);

/** What happens in it, under its name in Situations' list (the stalls are tiles there, with no room for it) and in Today's plan. */
export function gameAbout(game: Game, language: Language): string {
  const { name, gender } = FRIENDS[language];
  switch (game) {
    case 'tell': return `You get a picture. ${name} draws it from what you say.`;
    case 'move': return `You say what goes where, and ${name} carries it in.`;
    case 'differ': return `Ask ${name} about ${gender === 'female' ? 'her' : 'his'} picture to find what isn't the same.`;
    case 'meet': return 'Get to know someone over a drink.';
    case 'noodles': return 'Order noodles and something to drink.';
    case 'clothes': return 'Buy something to wear. You can ask for a lower price.';
    case 'fruit': return 'Buy fruit by the piece, the kilo or the bunch.';
    case 'lesson': return `${TUTOR.name} teaches you three counting words, and you use them.`;
    case 'play': return 'Act out a real situation, then go over what you said.';
    case 'drill': return 'One word or pattern, in lots of sentences.';
  }
}

/** Who the learner talks with: the friend, someone at the bar, or a stall's seller, whose name nobody gives and who is the woman in the drawing. */
export function rolesIn(picture: ChatPicture, language: Language): SituationRoles {
  if (picture.game === 'shop') return { you: 'a customer', them: `the seller at ${STALLS[picture.stall].place}`, name: 'The seller', gender: 'female' };
  if (picture.game === 'meet') return { you: 'someone on a night out', them: picture.back ? 'someone they met at the bar before' : 'someone they just met', name: picture.name, gender: picture.gender, age: (PEOPLE[picture.face] as { older?: true }).older ? 'older' : 'same' };
  if (picture.game === 'lesson' || picture.game === 'play' || picture.game === 'drill') return { you: 'a student', them: 'their Thai tutor', ...TUTOR };
  return friendRoles(language);
}

type Lines = Pick<Chat, 'lines'>;

/** What a turn is sent of it: only what the friend may know. */
export const sentOf = (chat: Lines, picture: ChatPicture) => ({
  game: picture.game ?? 'tell' as const, again: false, cat: false, unplaced: false, weather: false,
  ...(picture.game === 'shop' ? sellingSent(chat, picture) : picture.game === 'meet' ? meetingSent(chat, picture) : picture.game === 'lesson' ? lessonSent(chat, picture) : picture.game === 'play' ? playSent(chat, picture) : picture.game === 'drill' ? drillSent(chat, picture) : picture.game === 'move' ? movingSent(chat, picture) : picture.game === 'differ' ? differingSent(chat, picture) : pictureSent(picture, drawingOf(chat, picture))),
});

/** What the feedback is sent besides. */
export const answerOf = (chat: Lines, picture: ChatPicture) =>
  (picture.game === 'shop' ? sellingAnswer(chat, picture) : picture.game === 'meet' ? meetingAnswer(chat, picture) : picture.game === 'lesson' || picture.game === 'play' || picture.game === 'drill' ? { shows: [], off: [] } : picture.game === 'move' ? movingAnswer(chat, picture) : picture.game === 'differ' ? differingAnswer(chat, picture) : pictureAnswer(picture, drawingOf(chat, picture)));

/** Whether a turn is a server's that knows the game: it says what its line did, and for the later ones which game it took it for. One older than the people who come back takes them for somebody new. */
export const answersGame = (picture: ChatPicture, turn: { draw?: unknown; did?: unknown; game?: string }): boolean => (picture.game !== 'meet' || !picture.back || Array.isArray((turn.did as { recalled?: unknown } | null | undefined)?.recalled)) && !!(picture.game === 'shop' || picture.game === 'meet' || picture.game === 'lesson' || picture.game === 'play' || picture.game === 'drill' ? turn.did : turn.draw) && (!picture.game || turn.game === picture.game);

/** The picture for a conversation gone back to `lines`: what was found by an answer taken out isn't found anymore. */
export const pictureAt = (picture: ChatPicture, lines: Chat['lines']): ChatPicture => (picture.game === 'differ' ? { ...picture, found: foundBy({ lines }, picture) } : picture.game === 'play' ? playAt(picture, lines.length) : picture);

/** Something in a picture as the learner sees it, or saw it with only these lines said: a thing, or what somebody has on (`worn`). At the bar it's on the menu or the table, or in somebody's glass: `whose`. */
export type Seen = (Placed & { worn?: Garment }) | AtStall | { food: FoodId; whose?: string };
export function inPicture(chat: Pick<Chat, 'lines' | 'picture'>, point: Point): Seen {
  const { picture } = chat;
  if (picture?.game === 'shop') return isStallPoint(point) ? seenAt(saleNow(chat, picture), picture.stall, point) : { ware: STALLS[picture.stall].wares[0]! };
  if (picture?.game === 'meet') { const guest = guestAt(point); return guest ? inGlass(eveningOf(chat, picture), picture, guest) : { food: point as FoodId }; }
  const worn = asWorn(point), thing = worn?.who ?? (point as ThingId);
  const seen = !picture || picture.game === 'lesson' || picture.game === 'play' || picture.game === 'drill' ? [] : picture.game === 'move' ? [...roomNow(chat, picture), ...picture.carried] : picture.things;
  return { ...(seen.find((p) => p.thing === thing) ?? { thing }), ...(worn ? { worn: worn.garment } : {}) };
}

/**
 * What a line is sent with of what was picked for it. A glass is sent as the drink in it and who it's in front of, so that a
 * server older than glasses that can be picked still knows what "this" is.
 */
export function pointSent(chat: Pick<Chat, 'lines' | 'picture'>, index: number): { about?: string; glass?: Guest } {
  const l = chat.lines[index];
  if (l?.speaker !== 'you' || !l.about) return {};
  const guest = guestAt(l.about), seen = guest && inPicture({ ...chat, lines: chat.lines.slice(0, index) }, l.about);
  return seen && 'food' in seen ? { about: seen.food, glass: guest } : { about: l.about };
}

/** Something as it's said of the learner's line about it, aloud: at a stall and at the bar it's pointed at. */
export const seenSaid = (seen: Seen): string => ('food' in seen ? `Pointing at ${seen.whose ?? 'the'} ${FOODS[seen.food].english}` : 'ware' in seen ? `Pointing at the ${nameAt(seen)}` : `About the ${wordFor(seen.worn ?? seen.thing).english}`);

/** Who said one of their lines, as the screen writes it over the line: at the bar the waiter speaks too. */
export const nameOver = ({ picture, roles, lines }: Pick<Chat, 'picture' | 'roles' | 'lines'>, index: number): string => (picture?.game === 'meet' ? nameAbove({ lines }, index, picture) : picture?.game === 'play' ? playName(picture, index) : roles?.name ?? 'Them');
/** Who the answer being waited for comes from. */
export const nameWaitedFor = ({ picture, roles, lines }: Pick<Chat, 'picture' | 'roles' | 'lines'>): string => (picture?.game === 'meet' ? whoAnswers({ lines }, picture) : picture?.game === 'play' ? playName(picture, lines.length) : roles?.name ?? 'Them');
/** Whether a saved line's `about` is something this picture can have: at the bar, something that's served there or somebody's glass. */
export const isPoint = (picture: ChatPicture | undefined, v: unknown): v is Point => (picture?.game === 'shop' ? isStallPoint(v) : picture?.game === 'meet' ? !!picture.menu && (!!guestAt(v) || onOffer(picture).some((i) => i.id === v)) : picture?.game !== 'lesson' && picture?.game !== 'play' && picture?.game !== 'drill' && (isThing(v) || isWorn(v)));

/** A saved picture, or undefined when it isn't one. */
export function readPicture(v: unknown): ChatPicture | undefined {
  const game = (v as { game?: unknown } | null | undefined)?.game;
  return game === undefined ? readTold(v) : game === 'shop' ? readSelling(v) : game === 'meet' ? readStranger(v) : game === 'move' ? readMoving(v) : game === 'differ' ? readDiffering(v) : game === 'lesson' ? readTutoring(v) : game === 'play' ? readPlay(v) : game === 'drill' ? readDrill(v) : undefined;
}
