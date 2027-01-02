// Situations (docs/read-and-listen/architecture.md, Situations): a scene talked through with Claude, who plays
// the other person from the deck's words. The conversation lives here, in the app, and goes to the server with
// each turn. What's worth keeping in it, and what a line the owner wrote holds. Pure, so it's tested; nothing
// here grades a card or writes a note.
import type { SoFar } from './carryOn';
import type { Correction, Language, SituationConversation, SituationFeedback, SituationFocus, SituationLine, SituationRoles, SituationSetup, SituationTurn } from './api';
import { Refusal } from '../core/failure';
import { serverOutdated } from '../core/serverCopy';
import { LANGUAGES } from './languages';
import type { Particle } from './lessons';
import { friendRoles, friendScene, FRIENDS } from './justTalk';
import { lineRight } from './notMistake';
import { answerOf, answersGame, linesIn, pastTitle, pictureAt, pointSent, rolesIn, sceneOf, sentOf, type ChatPicture } from './picture/games';
import { readJudged, settledIn, type Tap } from './picture/lesson';
import { readMet } from './picture/meeting';
import type { LastNight } from './picture/tellFriend';
import { readChanges } from './picture/picture';
import { LINES_SENT, readDrilled } from './picture/drill';
import { linesBack, linesThere, readPlayed } from './picture/play';
import { readDid } from './picture/selling';
import type { Point } from './picture/stalls';
import { isRegisterLevel, registerChoice, type RegisterLevel } from './registerLevel';
import { triedOf, type Missing, type TryId } from './trying';

const AGE_TEXT = { older: 'older than you', same: 'about your age', younger: 'younger than you' } as const;
export const isAge = (v: unknown): v is keyof typeof AGE_TEXT => v === 'older' || v === 'same' || v === 'younger';
/** How old the other person is beside the learner, which decides how to address them; '' when the scene doesn't say. */
export const ageText = (roles: SituationRoles): string => (isAge(roles.age) ? AGE_TEXT[roles.age] : '');

/** Lines in a conversation; the server takes no more, except at the bar (`linesIn`). The screen offers to finish `NEARLY` lines before it's reached. */
export const MAX_LINES = 40;
const NEARLY = 10;
/** Characters in one of the owner's lines, as the server takes them. */
export const MAX_LINE = 400;

/** A line of theirs as the screen keeps it: the turn the server sent, and for one that says what something comes to at the bar, the amounts the learner took it for (picture/orders.ts). A line of the owner's is its text, the thing in the picture they picked with it, and in a lesson the button it came from (picture/lesson.ts). */
export type ChatLine = { speaker: 'them'; turn: SituationTurn; caught?: number[] } | { speaker: 'you'; text: string; about?: Point; tap?: Tap; typed?: boolean };

export interface Chat {
  language: SituationConversation['language'];
  scene: string;
  roles: SituationRoles | null;
  lines: ChatLine[];
  /** Their last line ended the scene. */
  done: boolean;
  /** The grammar topic this scene practices, when opened from one. */
  focus?: SituationFocus;
  /** Set when a cram or theme is being rehearsed (even with no words): the words, each "word (meaning)", that the other person works in where they fit. */
  words?: string[];
  /** The register this scene chose; unset, the server's Settings one applies. */
  register?: RegisterLevel;
  /** Set to 'tutor' (the stored name) when the other person is the one the learner is talking with about the scene, not a person the scene calls for. */
  partner?: Partner;
  /** What the learner prepared for the day (a cram's talking points, `preparedLines`), for the other person to steer by. */
  prepared?: string[];
  /** Corrections from earlier practice shown before this conversation (corrections.ts): Claude gives a chance to say each right, and the feedback says how it went. */
  earlier?: Correction[];
  /** And a word they were missing last time (missingWord.ts), which of all these they looked up in this one, and whether they've put them away (trying.ts). */
  missing?: Missing;
  looked?: TryId[];
  triesHidden?: boolean;
  /** Just talk (justTalk.ts): the other person is the language's friend, with no scene, and these are the things they remember. `lastNight`: the call is to tell them about an evening at the bar (picture/tellFriend.ts). */
  friend?: { memory: string[]; remember: boolean; lastNight?: LastNight };
  /** A scene done before (sceneHistory.ts), with the same person: how it went last time, what was different the times before, and what is this time, which the first turn says. Never shown: it's for the owner to find out. */
  again?: { last: SituationLine[]; before: string[]; changed?: string };
  /** A game with a picture and the language's friend (picture/games.ts). */
  picture?: ChatPicture;
  /** The learner says the first line; unset, the other person does. */
  starts?: 'you';
  /** Where the learner is and why, in English, which the server writes for a scene the learner starts (`withSetup`). Kept when the scene is done again, so it has the same reason to speak. */
  opening?: string;
  /** Picked up again from just before one of the learner's lines (`tryAgain`): which line, and what they said there last time. */
  retry?: Retry;
  /** The learner's lines before this one were checked in an earlier try, or before the conversation was carried on, so the feedback is about the ones from it on. */
  checkFrom?: number;
  /** Carried on after feedback partway (carryOn.ts): what it had had by then. */
  soFar?: SoFar;
}

/** The line a conversation was picked up again from. */
export interface Retry {
  from: number;
  /** What the learner said there last time. */
  said: string;
  /** What Claude corrected it to and what that says, when it had been checked and wasn't right. */
  corrected?: string;
  english?: string;
}

/** Who says the first line, as the start screens ask it (remembered: `Prefs.conversationStart`). */
export type Starter = 'them' | 'you';
export const STARTERS: readonly Starter[] = ['them', 'you'];

/**
 * Who the other person is: 'tutor', the person the learner is talking with, who asks about the scene (a
 * cram's rehearsal begins with this; the name predates crams being for any day the learner speaks the
 * language, and stays since conversations are kept with it), or whoever the scene calls for.
 */
export type Partner = 'tutor' | 'scene';

export function startChat(language: Chat['language'], scene: string, focus?: SituationFocus, words?: string[], register?: RegisterLevel, partner?: Partner, prepared?: string[]): Chat {
  return { language, scene: scene.trim(), roles: null, lines: [], done: false, ...(focus ? { focus } : {}), ...(words ? { words } : {}), ...registerChoice(register), ...(partner === 'tutor' ? { partner } : {}), ...(prepared?.length ? { prepared } : {}) };
}

/** A Just talk call with the language's friend: the roles are the friend's from the start, so the server never picks a name of its own. `remember`: whether the feedback says what to remember next. `lastNight`: what there is to tell them. */
export function startFriendChat(language: Chat['language'], memory: string[], remember: boolean, lastNight?: LastNight): Chat {
  return { language, scene: friendScene(language), roles: friendRoles(language), lines: [], done: false, friend: { memory, remember, ...(lastNight ? { lastNight } : {}) } };
}

/** A game with a picture: the language's friend, someone at the bar or a stall's seller says the first line. */
export function startPictureChat(language: Chat['language'], picture: ChatPicture): Chat {
  return { ...startChat(language, sceneOf(picture, language)), roles: rolesIn(picture, language), picture };
}

/** A scene done again with the person it was last done with, who is in the same place with one thing different. */
export function startAgain(past: { language: Chat['language']; scene: string; roles: SituationRoles; last: SituationLine[]; before: string[]; opening?: string }, like?: Pick<Chat, 'focus' | 'words' | 'register'>): Chat {
  return { ...startChat(past.language, past.scene, like?.focus, like?.words, like?.register), roles: past.roles, again: { last: past.last, before: past.before }, ...(past.opening ? { opening: past.opening } : {}) };
}

/** The new chat with who says the first line. */
export function startedBy(chat: Chat, starter: Starter): Chat {
  const { starts: _, ...rest } = chat;
  return starter === 'you' ? { ...rest, starts: 'you' } : rest;
}

/** Whether the server has to set the scene before the learner can start it: Just talk and a scene done again have their people already. */
export const needsSetup = (chat: Chat): boolean => chat.starts === 'you' && !chat.lines.length && !chat.roles;

/** The scene set for a learner who starts it: who is who, and why they're there. */
export const withSetup = (chat: Chat, setup: SituationSetup): Chat => ({ ...chat, roles: setup.roles, opening: setup.opening });

/** Whether the first line is the learner's to say now. */
export const yourOpening = (chat: Chat): boolean => chat.starts === 'you' && !chat.lines.length && !!chat.roles;

/** What a learner about to speak first is told: where they are and why. Never words to say. */
export function openingText(chat: Chat): string {
  const name = chat.roles?.name ?? 'them';
  if (chat.friend) return `${name} picked up. Say hello and start with anything you like.`;
  return chat.opening ?? `Say hello to ${name} and start the conversation.`;
}

/** What a conversation is called on its screen and in Past conversations. */
export const titleOf = (chat: Pick<Chat, 'friend' | 'scene' | 'language' | 'picture' | 'lines'>): string => (chat.friend ? `Just talk with ${FRIENDS[chat.language].name}` : chat.picture ? pastTitle(chat, chat.picture) : chat.scene);

/** Every line as the server is sent it. */
export const linesSent = (chat: Chat): SituationLine[] => chat.lines.map((l, i) => (l.speaker === 'them' ? { speaker: 'them', text: l.turn.line, ...(l.turn.repeat ? { repeat: true } : {}), ...(l.turn.met?.who === 'friend' ? { friend: true } : l.turn.met?.who === 'waiter' ? { waiter: true } : {}) } : { speaker: 'you', text: l.text, ...(l.typed ? { typed: true } : {}), ...pointSent(chat, i) }));

/**
 * What goes to the server with each turn: the scene, the parts, and every line as text. Thai also sends the learner's
 * polite ending, so their own lines are judged as a man's or a woman's. Of a picture, only what the friend may know.
 */
export function conversationOf(chat: Chat, particle?: Particle): SituationConversation {
  // How it went last time goes until their first line, which is when Claude chooses what's different.
  const first = !!chat.again && !chat.again.changed && !chat.lines.some((l) => l.speaker === 'them');
  // Back at the tutor's table, what was said in the place is over: she's sent the lines to go over instead (picture/play.ts). In a drill each thing she asks stands by itself.
  const play = chat.picture?.game === 'play' ? chat.picture : null, all = linesSent(chat), lines = play?.back ? linesBack(all, play) : chat.picture?.game === 'drill' ? all.slice(-LINES_SENT) : all;
  return { language: chat.language, scene: chat.scene, roles: chat.roles, lines, ...(chat.focus ? { focus: chat.focus } : {}), ...(chat.words?.length ? { words: chat.words } : {}), ...(chat.earlier?.length ? { earlier: chat.earlier.map((c) => c.id) } : {}), ...(chat.missing ? { missing: { word: chat.missing.word, english: chat.missing.english } } : {}), ...registerChoice(chat.register), ...(chat.partner === 'tutor' ? { partner: 'tutor' as const } : {}), ...(chat.partner === 'tutor' && chat.prepared?.length ? { prepared: chat.prepared } : {}), ...(chat.language === 'th' && particle ? { particle } : {}), ...(chat.again ? { again: { last: first ? chat.again.last : [], before: first ? chat.again.before : [], changed: chat.again.changed ?? '' } } : {}), ...(chat.friend ? { partner: 'friend' as const, remember: chat.friend.remember, ...(chat.friend.lastNight ? { last_night: chat.friend.lastNight } : {}), ...(chat.friend.memory.length ? { memory: chat.friend.memory } : {}) } : {}), ...(chat.opening ? { opening: chat.opening } : {}), ...(chat.checkFrom && !play?.back ? { check_from: chat.checkFrom } : {}), ...(chat.picture ? { picture: sentOf(chat, chat.picture) } : {}) };
}

/**
 * What goes to the server for the feedback: the same, with what was looked up and checked off of what there was to try to say, and for a picture
 * what it shows with what the learner could have said. `partway`: the conversation goes on afterwards (carryOn.ts), so what hasn't come up still can.
 */
export function finishedOf(chat: Chat, partway: boolean, particle?: Particle): SituationConversation {
  const sent = { ...conversationOf(chat, particle), ...triedOf(chat), ...(partway ? { partway: true } : {}) };
  return chat.picture && sent.picture ? { ...sent, picture: { ...sent.picture, ...answerOf(chat, chat.picture) } } : sent;
}

/**
 * A turn as the server sent it, ready to keep. One about a picture that doesn't say what it did in the game is from a server older
 * than that game, so it's refused (`answersGame`); anything it draws that this app can't is left out.
 */
export function readTurn(chat: Pick<Chat, 'picture'>, turn: SituationTurn): SituationTurn {
  if (!chat.picture) return turn;
  if (!answersGame(chat.picture, turn)) throw new Refusal(serverOutdated('try again then'));
  if (chat.picture.game === 'meet') {
    const { did, ...rest } = turn, met = readMet(did);
    // What it comes to is still to be picked out (picture/orders.ts), so it isn't over, whatever Claude says.
    return { ...rest, met, done: rest.done && !met.bill };
  }
  if (chat.picture.game === 'lesson') { const { did, ...rest } = turn; return { ...rest, judged: readJudged(did) }; }
  if (chat.picture.game === 'play') { const { did, ...rest } = turn; return { ...rest, played: readPlayed(did) }; }
  if (chat.picture.game === 'drill') { const { did, ...rest } = turn; return { ...rest, drilled: readDrilled(did) }; }
  return chat.picture.game === 'shop' ? { ...turn, did: readDid(turn.did) } : { ...turn, draw: readChanges(turn.draw) };
}

/**
 * Whether the text of their line at `index` shows by itself when their lines are heard only: once the learner has
 * answered it (or picked out the amount in it), or the conversation is over. The owner's choice, 31 December 2026, over only when it's asked for.
 */
export const answered = (chat: Pick<Chat, 'lines' | 'done'>, index: number): boolean => chat.done || chat.lines.slice(index).some((l, i) => (l.speaker === 'you' ? i > 0 : !i && !!l.caught));

/** The chat with their line added: the parts from a first turn, what is different in a scene done again, and whether it ended the scene. */
export function withTheirs(chat: Chat, turn: SituationTurn): Chat {
  const again = chat.again && turn.changed ? { again: { ...chat.again, changed: turn.changed } } : {};
  const { your_line, ...theirs } = turn;
  const last = chat.lines[chat.lines.length - 1];
  // Only its capitals can change: anything else isn't the line that was said.
  const lines = your_line && last?.speaker === 'you' && your_line.toLowerCase() === last.text.toLowerCase() ? [...chat.lines.slice(0, -1), { ...last, text: your_line }] : chat.lines;
  return { ...chat, ...again, roles: chat.roles ?? turn.roles ?? null, lines: [...lines, { speaker: 'them', turn: theirs }], done: turn.done };
}

/** The chat with the owner's line added, its spacing tidied. `about`: the thing in the picture it was said with. `tap`: the button in a lesson that said it. `typed`: sent from the typing box, so its spelling is their own. */
export function withMine(chat: Chat, text: string, about?: Point, tap?: Tap, typed?: boolean): Chat {
  return { ...chat, lines: [...chat.lines, { speaker: 'you', text: tidy(text), ...(about ? { about } : {}), ...(tap ? { tap } : {}), ...(typed ? { typed } : {}) }] };
}

/** Takes back the owner's last line, when the turn it asked for failed, so it can be sent again. */
export function withoutMine(chat: Chat): { chat: Chat; text: string; about?: Point; typed?: boolean } | null {
  const last = chat.lines[chat.lines.length - 1];
  if (!last || last.speaker !== 'you') return null;
  return { chat: { ...chat, lines: chat.lines.slice(0, -1) }, text: last.text, ...(last.about ? { about: last.about } : {}), ...(last.typed ? { typed: true } : {}) };
}

/** The most lines this conversation can have. */
export const mostLines = (chat: Pick<Chat, 'picture'>): number => linesIn(chat.picture) ?? MAX_LINES;
/** Whether it's close enough to the most it can have to say so. */
export const gettingLong = (chat: Pick<Chat, 'picture' | 'lines' | 'done'>): boolean => !chat.done && chat.lines.length >= mostLines(chat) - NEARLY;

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Whether a line can be sent: something in it, under the length the server takes, room for their reply, and the learner's turn. */
export function canSend(chat: Chat, text: string): boolean {
  const t = tidy(text);
  return !!t && t.length <= MAX_LINE && !chat.done && chat.lines.length + 2 <= mostLines(chat) && (yourOpening(chat) || chat.lines[chat.lines.length - 1]?.speaker === 'them');
}

/** The learner's lines the feedback is about, by their index: all of them, or since the point the conversation was picked up from. What a lesson put right as it was said isn't gone over again, nor what was said back at the tutor's table after a role-play, nor anything in a drill. */
export function linesToCheck(chat: Chat): Map<number, string> {
  if (chat.picture?.game === 'drill') return new Map();
  const settled = chat.picture?.game === 'lesson' ? settledIn(chat) : [], lines = chat.picture?.game === 'play' ? linesThere(chat.lines, chat.picture) : chat.lines;
  return new Map(lines.flatMap((l, i) => (l.speaker === 'you' && i >= (chat.checkFrom ?? 0) && !settled.includes(i) ? [[i, l.text] as const] : [])));
}

/** Whether there's anything to give feedback on: a line of the owner's that hasn't been checked. A lesson can be finished with nothing left to check in it: how its words went is still to be seen. So can going over a role-play, and a drill. */
export const canFinish = (chat: Chat): boolean => linesToCheck(chat).size > 0 || (chat.picture?.game === 'play' && !!chat.picture.back) || ((chat.picture?.game === 'lesson' || chat.picture?.game === 'drill') && chat.lines.some((l, i) => l.speaker === 'you' && i >= (chat.checkFrom ?? 0)));

/**
 * The conversation gone back to just before the learner's line `index`, to say it again and carry on with new
 * answers; null when that isn't a line of theirs. With `feedback` (from How it went) the lines before it have been
 * checked, so only new ones will be, and what there was to try to say in it has had its turn. Without it (in the
 * middle of a conversation) what hasn't been checked still is, all of it unless it was carried on from feedback.
 */
export function tryAgain(chat: Chat, index: number, feedback: Pick<SituationFeedback, 'lines'> | null): Chat | null {
  const line = chat.lines[index];
  if (line?.speaker !== 'you') return null;
  const judged = feedback?.lines.find((l) => l.index === index && !lineRight(l));
  const { earlier, missing, looked, triesHidden, soFar, ...rest } = chat;
  const lines = chat.lines.slice(0, index);
  return {
    ...rest,
    ...(feedback ? {} : { ...(earlier ? { earlier } : {}), ...(missing ? { missing } : {}), ...(looked ? { looked } : {}), ...(triesHidden ? { triesHidden } : {}), ...(soFar ? { soFar } : {}) }),
    ...(feedback ? { checkFrom: index } : chat.checkFrom === undefined ? {} : { checkFrom: Math.min(chat.checkFrom, index) }),
    lines,
    ...(chat.picture ? { picture: pictureAt(chat.picture, lines) } : {}),
    done: false,
    retry: { from: index, said: line.text, ...(judged?.corrected ? { corrected: judged.corrected, ...(judged.corrected_english ? { english: judged.corrected_english } : {}) } : {}) },
  };
}

/** The English words written in [brackets] in a line, for a word not known: shown as asked-for in the line. */
export function bracketed(text: string): string[] {
  return [...text.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1].trim()).filter(Boolean);
}

/** A line of the owner's split into its own words and the [bracketed] English ones, for drawing them apart. */
export function lineParts(text: string): { text: string; asked: boolean }[] {
  const out: { text: string; asked: boolean }[] = [];
  let at = 0;
  for (const m of text.matchAll(/\[([^\]]*)\]/g)) {
    if (m.index! > at) out.push({ text: text.slice(at, m.index), asked: false });
    out.push({ text: m[0], asked: true });
    at = m.index! + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at), asked: false });
  return out;
}

/** The most words a rehearsal sends, and the longest one with its meaning: the server's `MAX_REHEARSAL_WORDS` and `MAX_REHEARSAL_WORD`. */
export const REHEARSAL_WORDS_MAX = 15;
export const REHEARSAL_WORD_MAX = 200;
/** The most prepared lines a rehearsal sends, and the longest: the server's `MAX_PREPARED` and `MAX_PREPARED_LINE`. */
export const PREPARED_MAX = 16;
export const PREPARED_LINE_MAX = 240;
/** The longest scene the server takes. */
const SCENE_MAX = 200;

/** A cram or theme rehearsed in Situations: its title is the scene, and its words are worked into the other person's lines. */
export interface Rehearsal {
  language: Language;
  scene: string;
  words: string[];
  /** The cram's own register, when it chose one. */
  register?: RegisterLevel;
  /** Who the other person is to begin with: a rehearsal talks with the person the learner is talking with ('tutor') unless the route says 'scene'. */
  partner: Partner;
  /** The cram's talking points as labeled lines, which the other person steers by (sent only when the partner is 'tutor'). */
  prepared: string[];
}

/** The route parameters that open Situations on a rehearsal. A word too long to send is left out, and no more than `REHEARSAL_WORDS_MAX` go. */
export function rehearsalParams(language: Language, scene: string, words: { text: string; english: string }[], register?: RegisterLevel, prepared: string[] = []): Record<string, string> {
  const listed = words
    .map((w) => `${w.text.trim()} (${w.english.trim()})`)
    .filter((w, i) => words[i].text.trim() && words[i].english.trim() && w.length <= REHEARSAL_WORD_MAX)
    .slice(0, REHEARSAL_WORDS_MAX);
  const lines = preparedOf(prepared);
  return { id: 'situations', language, scene: scene.trim().slice(0, SCENE_MAX), words: JSON.stringify(listed), ...(register ? { register } : {}), ...(lines.length ? { prepared: JSON.stringify(lines) } : {}) };
}

/** Prepared lines as the server takes them: spacing tidied, none blank or too long, at most `PREPARED_MAX`. */
function preparedOf(lines: unknown[]): string[] {
  return lines
    .filter((l): l is string => typeof l === 'string')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l && l.length <= PREPARED_LINE_MAX)
    .slice(0, PREPARED_MAX);
}

/** The rehearsal a route's parameters ask for; undefined when there's no scene or the language isn't one Read & Listen plays. */
export function rehearsalOf(params: { language?: string; scene?: string; words?: string; register?: string; partner?: string; prepared?: string }): Rehearsal | undefined {
  const scene = params.scene?.trim().slice(0, SCENE_MAX);
  if (!scene || !params.language || !(params.language in LANGUAGES)) return undefined;
  let raw: unknown = [];
  try { raw = params.words ? JSON.parse(params.words) : []; } catch { /* no words */ }
  const words = (Array.isArray(raw) ? raw : []).filter((w): w is string => typeof w === 'string' && !!w.trim() && w.length <= REHEARSAL_WORD_MAX).slice(0, REHEARSAL_WORDS_MAX);
  let preparedRaw: unknown = [];
  try { preparedRaw = params.prepared ? JSON.parse(params.prepared) : []; } catch { /* none prepared */ }
  const prepared = preparedOf(Array.isArray(preparedRaw) ? preparedRaw : []);
  return { language: params.language as Language, scene, words, partner: params.partner === 'scene' ? 'scene' : 'tutor', prepared, ...(isRegisterLevel(params.register) ? { register: params.register } : {}) };
}
