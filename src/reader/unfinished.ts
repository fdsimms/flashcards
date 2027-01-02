// Conversations left partway, to go on with later (docs/read-and-listen/architecture.md, Situations, "Pausing for
// feedback"): kept as they're talked, on this phone only (unfinishedStorage.ts), until they're finished. Pure, so it's tested.
import type { Language } from './api';
import { FRIENDS } from './justTalk';
import { writtenWhen } from './journal';
import { readChat } from './pastConversations';
import { nameWaitedFor } from './picture/games';
import { TUTOR } from './picture/lesson';
import { eveningOf } from './picture/meeting';
import { canFinish, titleOf, type Chat } from './situations';

export interface Unfinished {
  /** When the conversation began, in ms since the epoch, which tells it from the others. */
  started: number;
  /** When it was last talked in. */
  at: number;
  handsFree: boolean;
  /** Their lines were heard only. */
  heardOnly: boolean;
  chat: Chat;
}

/** The most kept in each language, so that playing something else meanwhile doesn't lose one; the oldest go. */
export const UNFINISHED_KEPT = 3;
/** One not gone back to for this long goes. */
export const UNFINISHED_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
/** How long after it began the recordings of their lines can still be had: the server deletes them after two days (its `ClipCache.KEEP`). */
const RECORDINGS_MS = DAY_MS;

/** Whether a conversation is worth going back to: something was said in it that hasn't had feedback, or it's being carried on after some. */
export const worthKeeping = (chat: Chat): boolean => !!chat.soFar || canFinish(chat);

/** The list with one at the top as it is now. What a friend remembers isn't kept with it: it's read again when the call goes on. */
export function withUnfinished(list: readonly Unfinished[], now: Unfinished): Unfinished[] {
  let kept = 0;
  const one = now.chat.friend ? { ...now, chat: { ...now.chat, friend: { ...now.chat.friend, memory: [] } } } : now;
  return [one, ...list.filter((u) => u.started !== one.started)].filter((u) => u.chat.language !== one.chat.language || ++kept <= UNFINISHED_KEPT);
}

/** The list without the one that began then: it's finished, or was taken out. */
export const withoutUnfinished = (list: readonly Unfinished[], started: number): Unfinished[] => list.filter((u) => u.started !== started);

/** A language's, newest first. */
export const unfinishedIn = (list: readonly Unfinished[], language: Language, now: number): Unfinished[] =>
  list.filter((u) => u.chat.language === language && now - u.at < UNFINISHED_DAYS * DAY_MS);

/** Who it's with, as a sentence says it. At the bar, never a name that hasn't come up: remembering it is part of meeting somebody again. */
function withWhom({ chat }: Unfinished): string {
  const { picture } = chat;
  if (chat.friend) return FRIENDS[chat.language].name;
  if (picture?.game === 'shop') return 'the seller';
  if (picture?.game === 'meet') return eveningOf(chat, picture).known.has('name') ? picture.name : picture.back ? "someone you've met" : 'the stranger';
  if (picture?.game === 'play') return nameWaitedFor(chat).replace(/^The /, 'the ');
  return nameWaitedFor(chat);
}

/** Its row in Situations: going on with it, or only its feedback where the other person had ended it, then what it was and when. */
export function unfinishedRow(u: Unfinished, now: Date, dayStartsAtHour: number): { title: string; what: string; when: string } {
  const { chat } = u;
  const play = chat.picture?.game === 'play' ? chat.picture : null;
  return {
    // Once they're back from a role-play, or its other person has ended it, the tutor is who's next.
    title: play && (play.back || chat.done) ? chat.done && play.back ? `See how it went with ${TUTOR.name}` : `Go over it with ${TUTOR.name}` : chat.done ? `See how it went with ${withWhom(u)}` : `Keep talking with ${withWhom(u)}`,
    what: chat.friend ? 'Just talk' : chat.picture ? chat.scene : titleOf(chat),
    when: writtenWhen(new Date(u.at).toISOString(), now, dayStartsAtHour),
  };
}

/** The conversation to go on with. Once the recordings of their lines may be gone, the phone's voice says them. */
export const goneBackTo = ({ chat, started }: Unfinished, now: number): Chat =>
  (now - started < RECORDINGS_MS ? chat : { ...chat, lines: chat.lines.map((l) => (l.speaker === 'them' ? { ...l, turn: { ...l.turn, audio: null } } : l)) });

/** The list as it was saved, leaving out any that can't be read whole. */
export function parseUnfinished(value: unknown): Unfinished[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v): Unfinished[] => {
    const u = v as Partial<Unfinished> | null;
    const chat = readChat(u?.chat);
    return chat && typeof u?.started === 'number' && typeof u.at === 'number' ? [{ started: u.started, at: u.at, handsFree: u.handsFree === true, heardOnly: u.heardOnly === true, chat }] : [];
  });
}
