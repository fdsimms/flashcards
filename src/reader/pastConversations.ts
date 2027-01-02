// Past conversations (docs/read-and-listen/architecture.md, Situations, "Past conversations"): each finished
// Situations or Just talk conversation with its feedback, so How it went can be opened again later and any
// line of it tried again. Text only, in a file on the phone (pastConversationsStorage.ts), with a copy on the server unless
// that's turned off (conversationCopies.ts). Pure, so it's tested;
// nothing here grades a card.
import type { SoFar } from './carryOn';
import type { Language, SituationFeedback, SituationRoles, SituationTurn, Word } from './api';
import { writtenWhen } from './journal';
import { linesRight } from './notMistake';
import { isPoint, readPicture, type ChatPicture } from './picture/games';
import { isTap, readJudged } from './picture/lesson';
import { readMet } from './picture/meeting';
import { readLastNight } from './picture/tellFriend';
import { readChanges } from './picture/picture';
import { readPlayed } from './picture/play';
import { readDid } from './picture/selling';
import { rightShort } from './sceneHistory';
import { isAge, titleOf, type Chat, type ChatLine } from './situations';

export interface PastConversation {
  id: string;
  /** When its feedback came, in ms since the epoch. */
  at: number;
  /** Talked hands-free, so trying a line again from it is too. */
  handsFree: boolean;
  chat: Chat;
  feedback: SituationFeedback;
  /** Words they said afterwards that they'd been missing, added to the deck from Ask about this line (missingWord.ts). */
  wanted?: { word: string; english: string }[];
}

/** The most conversations kept for each language; the oldest go. */
export const CONVERSATIONS_KEPT = 30;

/**
 * A conversation as it's kept. What's only for the call itself is left out: the friend's memory (kept in its own
 * place, and read again when a line is tried again), how a scene went the time before, and each line's recording,
 * which the server deletes after a while (the phone's voice says the line instead).
 */
export function pastConversation(chat: Chat, feedback: SituationFeedback, handsFree: boolean, at: number): PastConversation {
  return {
    id: String(at),
    at,
    handsFree,
    chat: {
      ...chat,
      lines: chat.lines.map((l): ChatLine => (l.speaker === 'them' ? { ...l, turn: { ...l.turn, audio: null } } : l)),
      ...(chat.friend ? { friend: { ...chat.friend, memory: [] } } : {}),
      ...(chat.again ? { again: { ...chat.again, last: [] } } : {}),
    },
    feedback,
  };
}

/**
 * The list with one added at the top, and its language's oldest past `CONVERSATIONS_KEPT` gone. `instead`: when its feedback
 * partway came, where it was carried on from that (carryOn.ts), so it takes that one's place, with the words wanted then.
 */
export function withConversation(list: readonly PastConversation[], one: PastConversation, instead?: number): PastConversation[] {
  let kept = 0;
  const wanted = list.find((p) => p.at === instead)?.wanted;
  return [wanted ? { ...one, wanted } : one, ...list.filter((p) => p.id !== one.id && p.at !== instead)].filter((p) => p.chat.language !== one.chat.language || ++kept <= CONVERSATIONS_KEPT);
}

/** The list with one of them deleted. */
export const withoutConversation = (list: readonly PastConversation[], id: string): PastConversation[] => list.filter((p) => p.id !== id);

/** The list with the one from `at` holding this feedback: a line of it was said to be no mistake, or that was taken back. */
export const withFeedback = (list: readonly PastConversation[], at: number, feedback: SituationFeedback): PastConversation[] =>
  list.map((p) => (p.at === at ? { ...p, feedback } : p));

/** The list with the one from `at` holding this picture: what got done in a role-play was put right. */
export const withPicture = (list: readonly PastConversation[], at: number, picture: ChatPicture): PastConversation[] =>
  list.map((p) => (p.at === at ? { ...p, chat: { ...p.chat, picture } } : p));

/** A language's conversations, newest first. */
export const conversationsIn = (list: readonly PastConversation[], language: Language): PastConversation[] => list.filter((p) => p.chat.language === language);

/** What a conversation's row says: what it was, when, and how many lines were right (left out when Claude said nothing about any). */
export function conversationRow(p: PastConversation, now: Date, dayStartsAtHour: number): { title: string; when: string; right?: string } {
  const right = rightShort({ right: linesRight(p.feedback), asked: p.feedback.lines.length });
  return { title: titleOf(p.chat), when: writtenWhen(new Date(p.at).toISOString(), now, dayStartsAtHour), ...(right ? { right } : {}) };
}

const isText = (v: unknown): v is string => typeof v === 'string' && !!v;

function rolesOf(r: Partial<SituationRoles> | null | undefined): SituationRoles | null {
  return r && isText(r.you) && isText(r.them) && isText(r.name) && (r.gender === 'male' || r.gender === 'female') ? { you: r.you, them: r.them, name: r.name, gender: r.gender, ...(isAge(r.age) ? { age: r.age } : {}) } : null;
}

const wordsOf = (v: unknown): Word[] => (Array.isArray(v) ? v : []).filter((w): w is Word => typeof (w as Word | null)?.text === 'string');

function lineOf(l: unknown, picture: ChatPicture | undefined): ChatLine | null {
  const v = l as { speaker?: unknown; text?: unknown; about?: unknown; tap?: unknown; turn?: Partial<SituationTurn>; caught?: unknown } | null;
  if (v?.speaker === 'you' && isText(v.text)) return { speaker: 'you', text: v.text, ...(isPoint(picture, v.about) ? { about: v.about } : {}), ...(isTap(v.tap) ? { tap: v.tap } : {}), ...((v as { typed?: unknown }).typed === true ? { typed: true } : {}) };
  const t = v?.turn;
  if (v?.speaker !== 'them' || !t || !isText(t.line)) return null;
  const words = wordsOf(t.words);
  return { speaker: 'them', turn: { ...t, ...(t.draw ? { draw: readChanges(t.draw) } : {}), ...(t.did ? { did: readDid(t.did) } : {}), ...(t.met ? { met: readMet(t.met) } : {}), ...(t.judged ? { judged: readJudged(t.judged) } : {}), ...(t.played ? { played: readPlayed(t.played) } : {}), ...(t.pad ? { pad: wordsOf(t.pad) } : {}), line: t.line, english: typeof t.english === 'string' ? t.english : '', words, unknown: Array.isArray(t.unknown) ? t.unknown : [], done: !!t.done, audio: typeof t.audio === 'string' ? t.audio : null }, ...(Array.isArray(v.caught) ? { caught: v.caught.filter((n) => typeof n === 'number') } : {}) };
}

/** A Just talk call's friend, with the evening at the bar it was about where that's readable. */
function friendOf({ lastNight, ...friend }: NonNullable<Chat['friend']>): NonNullable<Chat['friend']> {
  const night = readLastNight(lastNight);
  return { ...friend, ...(night ? { lastNight: night } : {}) };
}

/** A conversation as it was saved, here or partway (unfinished.ts); null when it can't be read whole. */
export function readChat(value: unknown): Chat | null {
  const chat = value as Partial<Chat> | null | undefined;
  if (!chat || !isText(chat.language) || !isText(chat.scene) || !Array.isArray(chat.lines)) return null;
  const roles = rolesOf(chat.roles);
  const picture = chat.picture && readPicture(chat.picture);
  const lines = chat.lines.map((l) => lineOf(l, picture));
  const friend = chat.friend && friendOf(chat.friend);
  const soFar = chat.soFar && readSoFar(chat.soFar);
  if ((chat.picture && !picture) || (chat.soFar && !soFar) || !roles || !lines.length || !lines.every((l): l is ChatLine => l !== null)) return null;
  const { missing, ...rest } = chat;
  return { ...rest, language: chat.language, scene: chat.scene, roles, lines, done: chat.done === true, ...(picture ? { picture } : {}), ...(friend ? { friend } : {}), ...(soFar ? { soFar } : {}), ...(isText(missing?.word) && isText(missing.english) ? { missing } : {}) };
}

function readFeedback(feedback: Partial<SituationFeedback> | undefined): SituationFeedback | null {
  if (!feedback || !Array.isArray(feedback.lines) || !feedback.lines.every((l) => typeof l?.index === 'number' && typeof l.verdict === 'string')) return null;
  return { ...feedback, lines: feedback.lines, words: Array.isArray(feedback.words) ? feedback.words : [] };
}

function readSoFar(v: Partial<SoFar>): SoFar | null {
  const feedback = readFeedback(v.feedback);
  return feedback && typeof v.at === 'number' ? { ...v, at: v.at, feedback } : null;
}

/** The conversations as they were saved, leaving out any that can't be read whole: a line missing would put the feedback on the wrong ones. */
export function parsePastConversations(value: unknown): PastConversation[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v): PastConversation[] => {
    const p = v as Partial<PastConversation> | null;
    const chat = readChat(p?.chat), feedback = readFeedback(p?.feedback);
    if (!p || !isText(p.id) || typeof p.at !== 'number' || !chat || !feedback) return [];
    return [{
      id: p.id,
      at: p.at,
      handsFree: p.handsFree === true,
      chat,
      feedback,
      ...(Array.isArray(p.wanted) ? { wanted: p.wanted.filter((w) => isText(w?.word) && isText(w.english)) } : {}),
    }];
  });
}
