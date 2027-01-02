import { compareTyped } from '../core/typedCompare';
import type { Language, ReplyCheck, TalkConversation, TalkOpener, UnitSent } from '../reader/api';
import { COURSES, TALK_KINDS, talkStepId, wordsStarted, type CourseProgress, type CourseUnit, type TalkKind } from './courses';

/**
 * Each course unit's Listening card (a short conversation played, then a question about it) and Replying card (someone
 * says a line to the learner, who answers it aloud or typed): the audio lesson's and Situations' practice as cards, since
 * what isn't in the daily reviews wasn't being done (the owner's choice from a mock, 24 December 2026).
 *
 * The server writes several of each for a unit (`/api/unit-cards`, server/reader's unit_cards.py) and the phone keeps
 * them (unitTalkStorage.ts), so a card asks a different one each time. A card starts once its unit's words have been
 * started (`unitsStarted`) and the phone has something for it to ask.
 */

/** Something a Listening or Replying card asks, kept whole, so it can be shown again as it was after the server's are replaced. */
export type TalkQuestion =
  | { kind: 'listening'; unit: string; talk: TalkConversation }
  | { kind: 'replying'; unit: string; opener: TalkOpener };

/** What Anki on the computer asks, where the server's conversations aren't. */
const selfCheckOf = (kind: TalkKind, { scene }: CourseUnit): string => (kind === 'listening'
  ? `${scene}. Listen to something short on this, then say in English what it was about.`
  : `Imagine this scene. ${scene}. Think of two things someone could say to you there, and answer each aloud.`);

/** One card of each kind per unit. Its title is the unit's own, without its number, so moving a unit in the course never writes its cards again (`skillFrontKey`). */
export const TALK_CARDS: readonly { id: string; group: TalkKind; language: Language; unit: string; title: string; selfCheck: string }[] = TALK_KINDS.flatMap((group) =>
  (Object.entries(COURSES) as [Language, readonly CourseUnit[]][]).flatMap(([language, units]) =>
    units.map((u) => ({ id: talkStepId(group, u.id), group, language, unit: u.id, title: u.title, selfCheck: selfCheckOf(group, u) }))));

export const isTalkStep = (step: { group: string }): step is { group: TalkKind } => (TALK_KINDS as readonly string[]).includes(step.group);

/** A question's key: its conversation's first line, or the line to reply to. */
export const talkKey = (q: TalkQuestion): string => `${q.kind}:${q.kind === 'listening' ? q.talk.lines[0].text : q.opener.text}`;

/** The one of `set` to ask next: the first not asked lately, else the one asked longest ago. In order, not at random, so its sound can be made before the card comes up. */
export function nextTalk(set: readonly TalkQuestion[], recent: readonly string[]): TalkQuestion | undefined {
  return set.find((q) => !recent.includes(talkKey(q)))
    ?? [...set].sort((a, b) => recent.lastIndexOf(talkKey(a)) - recent.lastIndexOf(talkKey(b)))[0];
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && !!v;
const texts = (v: Record<string, unknown>, keys: readonly string[]): boolean => keys.every((k) => isText(v[k]));
const isIndex = (v: unknown, of: readonly unknown[]): boolean => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < of.length;

/** Whether `v` can be asked as it stands: one from an older shape, or from a server that writes another, is left out rather than half shown. */
export function isTalkQuestion(v: unknown): v is TalkQuestion {
  if (!isObject(v) || !isText(v.unit)) return false;
  if (v.kind === 'replying') return isObject(v.opener) && texts(v.opener, ['who', 'voice', 'place', 'text', 'english', 'example', 'example_english', 'reply', 'reply_english']);
  if (v.kind !== 'listening' || !isObject(v.talk)) return false;
  const { people, lines, choices, answer, line } = v.talk;
  return texts(v.talk, ['context', 'question', 'why'])
    && Array.isArray(people) && people.every((p) => isObject(p) && texts(p, ['name', 'voice']))
    && Array.isArray(lines) && lines.length > 0 && lines.every((l) => isObject(l) && texts(l, ['text', 'english']) && isIndex(l.speaker, people))
    && Array.isArray(choices) && choices.length > 1 && choices.every(isText)
    && isIndex(answer, choices) && isIndex(line, lines);
}

/** A unit as the server is told about it, to write its cards and to correct a reply by what it teaches. */
export const talkUnit = (unit: CourseUnit): UnitSent => ({
  id: unit.id, title: unit.title, goal: unit.goal, scene: unit.scene, points: [...unit.points], words: unit.words.map(([text, english]) => ({ text, english })),
});

/** What the server sent for a unit's card, as questions. */
export function talkSet(kind: TalkKind, unit: string, sent: { conversations?: readonly TalkConversation[]; openers?: readonly TalkOpener[] }): TalkQuestion[] {
  const all: TalkQuestion[] = kind === 'listening'
    ? (sent.conversations ?? []).map((talk) => ({ kind, unit, talk }))
    : (sent.openers ?? []).map((opener) => ({ kind, unit, opener }));
  return all.filter(isTalkQuestion);
}

/** Every card's questions on the phone, by step id. */
export type TalkSets = Record<string, TalkQuestion[]>;

/** What was saved, read back leniently: a question that isn't whole is dropped, and a card with none left counts as having none. */
export function parseTalkSets(raw: unknown): TalkSets {
  if (!isObject(raw)) return {};
  return Object.fromEntries(Object.entries(raw).flatMap(([stepId, set]) => {
    const whole = Array.isArray(set) ? set.filter(isTalkQuestion) : [];
    return whole.length ? [[stepId, whole]] : [];
  }));
}

/** The lines a question says, each with the voice it's said in, in the order they're heard. The example answer is said in the voice from Settings, so it has none. */
export const talkLines = (q: TalkQuestion): { text: string; voice?: string }[] => q.kind === 'listening'
  ? q.talk.lines.map((l) => ({ text: l.text, voice: q.talk.people[l.speaker].voice }))
  : [{ text: q.opener.text, voice: q.opener.voice }, { text: q.opener.reply, voice: q.opener.voice }, { text: q.opener.example }];

/** One thing said on a card, by itself or in turn with others. */
export type TalkLine = ReturnType<typeof talkLines>[number];

/** How wide each hidden line's bar is, in percent of the room: the longest line's nearly all of it, and a short one's still long enough to see it fill. */
export function barWidths(lines: readonly { text: string }[]): number[] {
  const longest = Math.max(1, ...lines.map((l) => l.text.length));
  return lines.map((l) => Math.round(30 + 62 * (l.text.length / longest)));
}

/** About how long the phone's voice takes to say a line, in seconds, for its bar to fill: a recording says its own length. */
export const secondsToSay = (text: string): number => 0.9 + text.length * 0.075;

/** How a Replying card was answered. With no `said`, only the example was looked at; with no `check`, nobody corrected it (`problem` says why). */
export interface TalkReply {
  /** The reply as it was corrected: for one said aloud, Claude's reading of what the phone wrote. */
  said?: string;
  /** Said aloud, its words put right by typing since or not. */
  spoken?: boolean;
  /** What the phone wrote of it, word for word. None for a reply that was typed, or put right by typing. */
  wrote?: string;
  check?: ReplyCheck;
  problem?: string;
  /** The learner said its correction was no mistake (src/reader/notMistake.ts). */
  dismissed?: boolean;
}

/** One line of what was answered, under its label. `quiet`: what the phone wrote, where it was taken as something else. */
export interface ReplyLine { label: string; text: string; quiet?: boolean }

const PHONE_WROTE = 'Your phone wrote';

/**
 * What a Replying card shows as the learner's answer. The phone mishears, so a word Claude took as another one is never
 * passed off as what they said: both are shown, with a way to change it beside them (the owner's choice from a mock,
 * 1 January 2027, over the two lines without one, and over leaving the card as it was).
 */
export function replyLines({ said, spoken, wrote, check }: TalkReply): ReplyLine[] {
  if (said === undefined) return [];
  if (!spoken) return [{ label: 'You wrote', text: said }];
  if (wrote !== undefined && check) {
    if (!compareTyped(said, wrote).sameWords) return [{ label: PHONE_WROTE, text: wrote, quiet: true }, { label: 'Taken as', text: said }];
    // Nobody could make it out, so it's the phone's words and may not be theirs.
    if (!check.corrected) return [{ label: PHONE_WROTE, text: wrote }];
  }
  return [{ label: 'You said', text: said }];
}

/** The one line the card keeps while that answer is being changed: what the phone wrote, or the words as last put right. */
export const changedLine = ({ said = '', wrote }: TalkReply): ReplyLine => (wrote === undefined ? { label: 'You said', text: said } : { label: PHONE_WROTE, text: wrote, quiet: true });

/** Whether `text` is the answer already on the card, as it was corrected: there's nothing to check again. */
export const sameReply = (before: TalkReply, text: string): boolean => !!before.check?.corrected && before.said === text;

/**
 * What a corrected answer changes among the kept mistakes when it's given in place of `before`: the earlier answer's correction
 * comes out, since it was made from words the learner says were wrong, and its own counts, unless the server answered with that same one.
 */
export function mistakesAfter(before: TalkReply | undefined, check: ReplyCheck): { counts: boolean; takeOut?: { id: number; case?: string | null; governor?: string | null } } {
  const old = before?.check;
  const same = typeof old?.correction === 'number' && old.correction === check.correction;
  return {
    counts: !!check.mistake && !same,
    takeOut: typeof old?.correction === 'number' && !same && !before?.dismissed ? { id: old.correction, case: old.mistake?.case, governor: old.mistake?.governor } : undefined,
  };
}

/** The longest reply the server takes (`MAX_SAID`, server/reader's unit_cards.py). */
export const MAX_REPLY = 300;

/** How many cards' questions a session asks the server to write for a language, so a learner far into a course has a few cards' written, not all of them. */
export const TALKS_ASKED = 4;

/** A Listening or Replying card, for working out what to ask the server to write (`talksWanted`). */
export interface TalkCardPlace {
  stepId: string;
  language: Language;
  /** It can come up in Review now. */
  live: boolean;
  /** Its unit's words have been started, or the unit before's have: it comes next. */
  soon: boolean;
}

/** The Listening and Replying cards the decks have, as each course stands, for `talksWanted`. A card that isn't in the deck or that was stopped is left out. */
export function talkPlaces(courses: readonly CourseProgress[]): TalkCardPlace[] {
  return courses.flatMap(({ language, units }) => {
    const started = wordsStarted(units);
    return units.flatMap((u, i) => u.talks.flatMap((t): TalkCardPlace[] => (t.state === 'none' || t.state === 'stopped' ? [] : [{
      stepId: talkStepId(t.kind, u.unit.id), language, live: t.state !== 'waiting', soon: i === 0 || started[i] || started[i - 1],
    }])));
  });
}

/**
 * The cards whose questions to ask the server for, by step id: one already in Review that has none on this phone first,
 * then those that start soon, a unit ahead so they're written by the time its words are, in the course's order.
 */
export function talksWanted(cards: readonly TalkCardPlace[], have: (stepId: string) => boolean): string[] {
  const place = new Map(TALK_CARDS.map((c) => [c.id, TALK_KINDS.indexOf(c.group) + 2 * COURSES[c.language]!.findIndex((u) => u.id === c.unit)]));
  const out: string[] = [];
  for (const language of new Set(cards.map((c) => c.language))) {
    const missing = cards.filter((c) => c.language === language && (c.live || c.soon) && !have(c.stepId) && place.has(c.stepId))
      .sort((a, b) => Number(b.live) - Number(a.live) || place.get(a.stepId)! - place.get(b.stepId)!);
    out.push(...[...new Set(missing.map((c) => c.stepId))].slice(0, TALKS_ASKED));
  }
  return out;
}

/**
 * The rating to outline once a card is answered: Good for the right choice, and Again for a wrong one or "I don't know"
 * (`picked` is -1 then). A checked reply is Again when it missed what the unit teaches or didn't answer the line
 * (`missed`), unless the learner says that wasn't a mistake, and Good with a slip in anything else, which is still corrected. Nothing for a reply that wasn't checked, or an example only
 * looked at. Only a suggestion: the learner taps the rating.
 */
export function talkRating(q: TalkQuestion, given: { picked?: number; reply?: TalkReply }): 1 | 3 | undefined {
  if (q.kind === 'listening') return given.picked === undefined ? undefined : given.picked === q.talk.answer ? 3 : 1;
  const check = given.reply?.check;
  return check && (check.missed && !given.reply?.dismissed ? 1 : 3);
}
