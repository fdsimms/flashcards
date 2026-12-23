import type { Language } from '../reader/api';
import type { Aspect } from './aspectTags';
import { isOmnilanguage } from './cards';
import { addCalendarDays, dayKeyOf, nextStudyDayStart, studyDayKey, studyDayStart } from './day';
import { headword } from './forms';
import { htmlToText } from './html';
import { LANGUAGE_ORDER, flaggedName } from '../reader/languages';
import { isRegisterLevel, type RegisterLevel } from '../reader/registerLevel';
import { isReaderLanguage, readerLanguageOf } from './leechHint';
import { noteHasTag } from './priority';
import { isSkillNote } from './skillTag';
import type { Card, Note } from './types';

/**
 * A cram (Practice, Cram): the plan for a day the learner will speak the language (a lesson, a trip,
 * a meetup): the words to know by then, the questions to ask, and what to talk about. The words are the
 * notes carrying the cram's tag (`cram::<id>`), so Anki and Claude see them too and can add to them.
 * Until the date:
 *
 * - **Practice**, a pass through what isn't ready yet (`practiceProgress`), can be started any time,
 *   as often as wanted. Once the cram has talking points it goes by their lines (`practiceItems`,
 *   `cramLines`): a line to say or a question to ask, English shown and the line said; an answer, the
 *   other person's question heard and answered. A cram with no talking points goes by its words,
 *   meaning asked and word answered. It's practice, never a rating: a pass's Missed it and Got it are
 *   kept in the cram, on the phone, and nothing reaches FSRS (`cramRound.ts`, tests/core/cramRound.test.ts).
 * - **The review cap**: a card in a cram whose next review would land after the day before the date is
 *   due then instead (`capDays`, passed to the scheduler's `review`, and `cardsToCap` for cards already
 *   scheduled past it). Only ever earlier, so FSRS still sees the real time between reviews.
 *
 * Afterwards, the lines said on the day are checked off (lesson mode, or the MCP's take_lesson_notes
 * during the call), and the ones not said are offered to the next cram (`carryOver`); a cram with no
 * talking points checks off its words instead, and offers the ones not used. One left unfinished finishes by itself `AUTO_FINISH_DAYS`
 * study days after its day (`autoFinished`). Pure, so it's tested. Crams are kept in the Anki collection
 * (src/anki/crams.ts), so a sync carries them and the MCP reads and adds to them, or on the phone alone
 * (SQLite) while Franki has no collection (`Repo.listCrams`); `src/ui/useCrams.ts` reads them.
 */

export const CRAM_TAG_PREFIX = 'cram::';
const HOUR_MS = 3600000;

export interface CramRound {
  /** When the round ended, ISO. */
  finishedAt: string;
  /** Every note in the round, so a word added afterwards reads as not yet practiced. */
  noteIds: string[];
  /** The notes missed at least once in the round. */
  missed: string[];
  /**
   * Stopped before the end (`partialRecord`): `noteIds` holds only what was answered. It counts toward
   * ready like any round, but not as the day's practice done (`practicedOn`), so the Next card still asks.
   */
  partial?: boolean;
}

/** A line in the cram's language with its English. */
export interface CramLine {
  text: string;
  english: string;
}

/**
 * A talking point (cramThemes.ts), kept to talk from at the lesson: its title, what the learner will
 * say (written from what they said they want to talk about, or for an idea), the questions the
 * other person is likely to ask with an answer ready, and the questions the learner asks them. One
 * kept before there were two kinds of questions has only `questions`; one kept before `says` had a
 * single `story`, read as one line (`parseCram`).
 */
export interface CramTalk {
  title: string;
  /** Questions the learner asks the other person. */
  questions: CramLine[];
  /** Questions the other person is likely to ask, each with an answer the learner could give. */
  expects?: { question: CramLine; answer: CramLine }[];
  /** What the learner will say about it, one line each, in the first person. */
  says?: CramLine[];
  /** Words its lines used that the learner hadn't studied when it was written, with a meaning where the server kept one. */
  unknown?: { word: string; english: string }[];
  /** The questions of `questions` asked in the lesson (lesson mode), by their text. */
  asked?: string[];
}

/** A question to ask about the language, typed on the cram's page and checked off in lesson mode once asked. */
export interface CramQuestion {
  id: string;
  text: string;
  asked?: boolean;
}

/**
 * A line in the cram's language with its English, kept on the cram alone: it is never a note, never
 * tagged and never scheduled, and a card is made from it only when the learner asks (cramPhrases.ts).
 * `reading` is the romanization where the language has one.
 */
export interface CramPhrase {
  text: string;
  english: string;
  reading?: string;
  /** A sentence frame (src/tools/frames.ts) with one of the cram's words in its slot: the frame's id. */
  frame?: string;
  /** A frame sentence's Russian or Polish verb's aspect, shown with its English (`FrameView.aspect`). */
  aspect?: Aspect;
  /** Set on a line got wrong in Situations (cramMissed.ts): what the learner said, `text` being it said right. */
  youSaid?: string;
}

/** A card asked of Claude for the cram (Add, Make a card): the word in the language and its meaning. */
export interface CramRequest {
  text: string;
  english: string;
}

export interface Cram {
  /** The tag's last part, from the name and date (`cramId`). */
  id: string;
  name: string;
  /** The day it's for, `YYYY-MM-DD` (a calendar day; its study day is the one starting that morning). */
  date: string;
  createdAt: string;
  /** New notes made in the note editor while the cram runs get its tag (`runningCramTags`). */
  addNew: boolean;
  rounds: CramRound[];
  /** Notes brought in from the cram before, unused there: shown as "From last time" until practiced. */
  carriedIn?: string[];
  /** When At the lesson's Finish was pressed: the cram is over, and its tag is taken off its notes. */
  finishedAt?: string;
  /** The notes checked off as used on the day. */
  used?: string[];
  /** The notes not used, once finished: offered to the next cram. */
  unused?: string[];
  /** The cram the unused notes were taken into, once they were. */
  carriedTo?: string;
  /** The language picked for it. Unset, it is the one most of its words are in (`cramLanguage`). */
  language?: Language;
  /** The themes used for it (Talking points), in the order they were added. */
  themes?: CramTalk[];
  /** How casual or formal its talking points, lesson and rehearsals are written. Unset, it follows Settings (`registerLevel.ts`). */
  register?: RegisterLevel;
  /** The audio lesson made from the words (Read & Listen), the words it was made from, and the talking points' lines it teaches (`cramLessonPhrases`). */
  lesson?: { id: number; noteIds: string[]; lines?: string[] };
  /** What really happened, in the learner's words (Talking points): the stories and answers are written from it. */
  facts?: string;
  /** Questions about the language to ask on the day (how to say something, a grammar point), typed on the cram's page. */
  questions?: CramQuestion[];
  /** Phrases to practice for it (Phrases): typed in Add or suggested, heard in Listen, rehearsed, and tried in a round. */
  phrases?: CramPhrase[];
  /** The phrases checked off as used on the day, by `phraseKey`. */
  usedPhrases?: string[];
  /** The talking points' lines to say and answers checked off as said on the day, by their round id (`lineRoundId`). A question asked is in its talk's `asked`, a phrase in `usedPhrases` (`lineSaid`). */
  saidLines?: string[];
  /** Words and phrases typed in during the lesson (lesson mode), to make cards from afterwards. */
  captured?: string[];
  /** Notes taken during the lesson, in the learner's words (the MCP's take_lesson_notes, on a laptop during the call). */
  lessonNotes?: string;
  /**
   * What the learner picked up at the cram before, brought in when this one was started (`carryOver`'s
   * `learned`): the words jotted down there and its lesson notes, with that cram's name. Its words the
   * deck has join this cram; the page shows the rest with a way to make cards, and the notes.
   */
  lastLesson?: LastLesson;
  /** Cards asked of Claude for it, shown as being written until a note with the word is in the cram (`pendingRequests`). */
  requested?: CramRequest[];
  /** Started with no name: it has a stand-in until the talking point kept names it (`withThemes`), and its ideas aren't angles on that name (`themeTopic`). */
  untitled?: boolean;
  /** The study day (`studyDayKey`) its Today card was dismissed on: the card stays away for that day only. */
  dismissedOn?: string;
  /** The study days (`studyDayKey`) Listen and Rehearse were last opened on, so the Next card can move on (`cramNextStep`). */
  listenedOn?: string;
  rehearsedOn?: string;
}

/** The languages a cram can be set to, each with its flag, as the editor's Language list shows them. */
export const CRAM_LANGUAGE_CHOICES: { code: Language; label: string }[] = LANGUAGE_ORDER.map((code) => ({ code, label: flaggedName(code) }));

/** A route's `language` as one a cram can be in, or undefined. */
export const cramLanguageParam = (raw: string | undefined): Language | undefined => LANGUAGE_ORDER.find((code) => code === raw);

/** The tag a cram's notes carry. */
export const cramTag = (cram: Pick<Cram, 'id'>) => `${CRAM_TAG_PREFIX}${cram.id}`;

/**
 * The id for a new cram: the name in lowercase letters and digits joined by hyphens, then the date,
 * so two crams named "Thai lesson" on different days get different tags. Characters an Anki search
 * treats specially (`_`, `*`, quotes, spaces, `:`) never get in. One already taken gets a number.
 */
export function cramId(name: string, date: string, taken: Iterable<string> = []): string {
  const words = name.toLowerCase().normalize('NFC').match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const base = [...words, date].join('-');
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) if (!used.has(`${base}-${n}`)) return `${base}-${n}`;
}

/** Why a name or date can't be saved, in the words to show, or undefined when they can. */
export function cramProblem(name: string, date: string, now: Date, dayStartsAtHour: number): string | undefined {
  if (!name.trim()) return 'Give the cram a name, e.g. "Thai lesson".';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'Choose a date.';
  if (date < studyDayKey(now, dayStartsAtHour)) return 'Choose today or a day after it.';
  return undefined;
}

/** The date as a local Date at noon, clear of any DST change at midnight. */
export function cramDay(cram: Pick<Cram, 'date'>): Date {
  const [y, m, d] = cram.date.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

/** The start of the cram's study day: its date at the hour the study day starts (a 1 PM rollover too). */
export function cramDayStart(cram: Pick<Cram, 'date'>, dayStartsAtHour: number): Date {
  const [y, m, d] = cram.date.split('-').map(Number);
  return new Date(y, m - 1, d, dayStartsAtHour);
}

/** When the cram's day ends: the start of the study day after it. */
export const cramEnd = (cram: Pick<Cram, 'date'>, dayStartsAtHour: number) => nextStudyDayStart(cramDayStart(cram, dayStartsAtHour), dayStartsAtHour);

/** Running: not finished, and its day hasn't ended. Rounds, the cap and adding new cards apply only then. */
export const isRunning = (cram: Cram, now: Date, dayStartsAtHour: number) => !cram.finishedAt && now < cramEnd(cram, dayStartsAtHour);

/** Its day has ended and Finish hasn't been pressed (`isAskingHowItWent` is the part Today still asks about). */
export const isAwaitingFinish = (cram: Cram, now: Date, dayStartsAtHour: number) => !cram.finishedAt && now >= cramEnd(cram, dayStartsAtHour);

/**
 * Today asks how it went only until the end of the study day after the lesson's. Past that it is
 * stale, so Today stops asking; the cram's page and list still offer the check-off (`isAwaitingFinish`).
 */
export const isAskingHowItWent = (cram: Cram, now: Date, dayStartsAtHour: number) =>
  isAwaitingFinish(cram, now, dayStartsAtHour) && now < nextStudyDayStart(cramEnd(cram, dayStartsAtHour), dayStartsAtHour);

/** Its Today card was dismissed during this study day. It comes back the next one. */
export const isDismissedToday = (cram: Pick<Cram, 'dismissedOn'>, now: Date, dayStartsAtHour: number) => cram.dismissedOn === studyDayKey(now, dayStartsAtHour);

/** Study days from today to the cram's day: 0 on the day itself. */
export function daysUntil(cram: Pick<Cram, 'date'>, now: Date, dayStartsAtHour: number): number {
  const from = studyDayStart(now, dayStartsAtHour);
  const to = cramDayStart(cram, dayStartsAtHour);
  // Whole days between two day starts, rounded so a DST change's 23 or 25 hours count as one.
  return Math.round((to.getTime() - from.getTime()) / (24 * HOUR_MS));
}

/** The notes in a cram: those carrying its tag. */
export const cramNotes = (cram: Pick<Cram, 'id'>, notes: Iterable<Note>): Note[] => [...notes].filter((n) => noteHasTag(n, cramTag(cram)));

export type WordState = 'missed' | 'got' | 'carried' | 'new' | 'none';

/**
 * What the cram page says about a word: missed or got in the last round it was in, else brought
 * in from the last cram, else not studied yet (`isNew`: every card of the note still New), else nothing.
 */
export function wordState(cram: Cram, noteId: string, isNew: boolean): WordState {
  const last = [...cram.rounds].reverse().find((r) => r.noteIds.includes(noteId));
  if (last) return last.missed.includes(noteId) ? 'missed' : 'got';
  if (cram.carriedIn?.includes(noteId)) return 'carried';
  return isNew ? 'new' : 'none';
}

/** The notes missed when last asked, which the next round asks first: the last round, and for a round stopped partway the ones before it for what it never reached. */
export function lastMissed(cram: Cram): Set<string> {
  // Each item's latest showing: a round stopped partway speaks only for what it asked, and the rounds
  // before it for the rest, back to the last whole one.
  const out = new Set<string>();
  const seen = new Set<string>();
  for (const r of [...cram.rounds].reverse()) {
    for (const id of r.noteIds) {
      if (seen.has(id)) continue;
      seen.add(id);
      if (r.missed.includes(id)) out.add(id);
    }
    if (!r.partial) break;
  }
  return out;
}

/** The cram with a round added. */
export const withRound = (cram: Cram, round: CramRound): Cram => ({ ...cram, rounds: [...cram.rounds, round] });

/**
 * The cram finished at the lesson: the notes checked off are used, the rest are kept for the next cram.
 * A cram practiced by its lines (`practiceItems`) is checked off by line instead, and its lines not said
 * are what the next cram takes (`carryOver`), so it keeps no word lists.
 */
export function finished(cram: Cram, noteIds: string[], used: Iterable<string>, now: Date): Cram {
  if (practiceItems(cram, noteIds).unit === 'line') return { ...cram, finishedAt: now.toISOString(), used: [], unused: [] };
  const usedSet = new Set(used);
  return {
    ...cram,
    finishedAt: now.toISOString(),
    used: noteIds.filter((id) => usedSet.has(id)),
    unused: noteIds.filter((id) => !usedSet.has(id)),
  };
}

/**
 * How many study days after a cram's day it waits to be finished by hand (Today asks how it went)
 * before it finishes by itself: the days just after are when the learner still remembers which
 * words came up, and past them an unfinished cram only kept a card on Today, and a task in
 * dundundun (`useCramsReport`), for good.
 */
export const AUTO_FINISH_DAYS = 3;

/** When an unfinished cram finishes by itself: the start of the study day `AUTO_FINISH_DAYS` after the one following its day. */
export const autoFinishAt = (cram: Pick<Cram, 'date'>, dayStartsAtHour: number): Date => addCalendarDays(cramEnd(cram, dayStartsAtHour), AUTO_FINISH_DAYS);

/** The last study day it can be finished by hand, as the cram's page says it: "Wednesday, Dec 3". */
export function lastDayToFinish(cram: Pick<Cram, 'date'>): string {
  const [y, m, d] = cram.date.split('-').map(Number);
  return fullDate({ date: dayKeyOf(new Date(y, m - 1, d + AUTO_FINISH_DAYS, 12)) });
}

/**
 * The cram finished by itself, or undefined while it isn't due to be (finished already, or still
 * within `AUTO_FINISH_DAYS` of its day). It is exactly Finish in lesson mode (`finished`) with the
 * words checked off there so far (`used`, usually none): the rest are kept for the next cram. It is
 * stamped at `autoFinishAt`, not `now`, so two devices that both do it before a sync write the same cram.
 */
export function autoFinished(cram: Cram, noteIds: string[], now: Date, dayStartsAtHour: number): Cram | undefined {
  if (cram.finishedAt) return undefined;
  const at = autoFinishAt(cram, dayStartsAtHour);
  return now >= at ? finished(cram, noteIds, cram.used ?? [], at) : undefined;
}

/** A kept `lastLesson`, or undefined when it isn't one (an older or hand-edited value). */
function lastLessonOf(v: unknown): LastLesson | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const words = Array.isArray(o.words) ? o.words.filter((w): w is string => typeof w === 'string') : [];
  const notes = typeof o.notes === 'string' && o.notes.trim() ? o.notes : undefined;
  return words.length || notes ? { from: typeof o.from === 'string' ? o.from : '', words, ...(notes ? { notes } : {}) } : undefined;
}

/** What the last lesson taught, kept on the cram after it (`Cram.lastLesson`). */
export interface LastLesson { from: string; words: string[]; notes?: string }

/**
 * What a new cram may bring in from the last one (`carryOver`): words or the lines not said there,
 * the phrases not used and the questions not asked; and, offered on its own, what was picked up
 * there (`learned`).
 */
export interface CarryOver { from: Cram; noteIds: string[]; talks: CramTalk[]; phrases: CramPhrase[]; questions: CramQuestion[]; learned?: LastLesson }

/**
 * What a new cram may bring in from the cram finished most recently, unless it was already taken
 * into another. A cram practiced by its lines brings the lines not said there (`leftoverOf`) and no
 * words: the lines bring their own words, and a word added by hand that no line used isn't worth
 * another lesson by default. Any other cram brings its unused notes, leaving out notes deleted since,
 * and its phrases not used. Either brings its questions about the language not asked, unchecked.
 */
export function carryOver(crams: Cram[], noteIds: Set<string>): CarryOver | undefined {
  const from = crams
    .filter((c) => c.finishedAt && !c.carriedTo)
    .sort((a, b) => (a.finishedAt! < b.finishedAt! ? 1 : -1))[0];
  if (!from) return undefined;
  const left = leftoverOf(from);
  const ids = hasTalkLines(from) ? [] : from.unused?.filter((id) => noteIds.has(id)) ?? [];
  const questions = (from.questions ?? []).filter((q) => !q.asked).map(({ asked: _, ...q }) => q);
  const learned = learnedAt(from);
  return ids.length || left.talks.length || left.phrases.length || questions.length || learned
    ? { from, noteIds: ids, ...left, questions, ...(learned ? { learned } : {}) }
    : undefined;
}

/** What was picked up at a cram's lesson: the words jotted down there and its notes, or undefined when neither. */
export function learnedAt(cram: Cram): LastLesson | undefined {
  const words = cram.captured ?? [];
  const notes = cram.lessonNotes?.trim();
  return words.length || notes ? { from: cram.name, words, ...(notes ? { notes } : {}) } : undefined;
}

/** Whether "Start with" has the last cram's leftovers to offer (anything but what was picked up there, offered on its own). */
export const hasLeftovers = (carried: CarryOver): boolean =>
  !!(carried.noteIds.length || carried.talks.length || carried.phrases.length || carried.questions.length);

/** What "Start with" says of what was picked up: "3 words and your notes from your last lesson". */
export function learnedText(learned: LastLesson): string {
  const n = learned.words.length;
  const words = n ? `${n === 1 ? '1 word' : `${n} words`} you picked up` : '';
  return `${[words, learned.notes ? 'your notes' : ''].filter(Boolean).join(' and ')} from your last lesson`.replace(/^./, (c) => c.toUpperCase());
}

/** What "Start with" offers from the last cram: "3 lines and 1 question you didn't get to last time". */
export function carriedText(carried: CarryOver): string {
  const count = (n: number, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : []);
  const lines = hasTalkLines(carried.from) ? cramLines({ themes: carried.talks, phrases: carried.phrases }).length : 0;
  const parts = [
    ...count(lines, 'line', 'lines'),
    ...count(carried.noteIds.length, 'word', 'words'),
    ...(lines ? [] : count(carried.phrases.length, 'phrase', 'phrases')),
    ...count(carried.questions.length, 'question', 'questions'),
  ];
  const listed = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  return `${listed} you didn't get to last time`;
}

/** The cram's language: the one picked for it, else the one most of its words are in. */
export const cramLanguageOf = (cram: Cram, notes: Iterable<Note>): Language | undefined => cram.language ?? cramLanguage(cramNotes(cram, notes));

/**
 * The tags a new note gets (the note editor, the note queue's Approve all): every running cram that
 * adds new cards and is in the note's language (`readerLanguageOf`), so a batch of Norwegian notes
 * never lands in a Thai cram. A note in no language Read & Listen knows joins only crams in none.
 */
export function runningCramTags(crams: Cram[], notes: Iterable<Note>, language: Language | undefined, now: Date, dayStartsAtHour: number): string[] {
  const all = [...notes];
  return crams.filter((c) => c.addNew && isRunning(c, now, dayStartsAtHour) && cramLanguageOf(c, all) === language).map(cramTag);
}

/**
 * The day a review is due by, as days from today, for a cram `days` away: the day before the cram,
 * so a word that lapses in that last review still has a day to be seen again. A cram tomorrow can't
 * go earlier than tomorrow, so it stays at 1. Both the scheduler's cap and the cards already
 * scheduled later read it through `capDays`, so they can't disagree.
 */
export const capTarget = (days: number): number => (days >= 2 ? days - 1 : days);

/**
 * The most days a review of this note may be put off, from today: the days until the day before
 * the earliest running cram it's in (`capTarget`). Undefined when it's in none, or the cram is
 * today (a review answered on the day itself is scheduled as usual: the cram has done its work by then).
 */
export function capDays(crams: Cram[], note: Note | undefined, now: Date, dayStartsAtHour: number): number | undefined {
  if (!note) return undefined;
  const days = crams
    .filter((c) => isRunning(c, now, dayStartsAtHour) && noteHasTag(note, cramTag(c)))
    .map((c) => daysUntil(c, now, dayStartsAtHour))
    .filter((d) => d >= 1)
    .map(capTarget);
  return days.length ? Math.min(...days) : undefined;
}

/**
 * Cards already scheduled after a running cram's day, with the days from today to put them at:
 * reviews only (a learning card is due within the day, a new one isn't scheduled) with a last
 * answer recorded, not suspended, not in an Anki filtered deck. Set with Anki's Set Due Date, which keeps the memory state.
 */
export function cardsToCap(crams: Cram[], notes: Iterable<Note>, cards: Iterable<Card>, now: Date, dayStartsAtHour: number): Map<number, Card[]> {
  const byNote = new Map<string, Note>();
  for (const n of notes) byNote.set(n.id, n);
  const out = new Map<number, Card[]>();
  for (const card of cards) {
    // A review with no last answer recorded would have its memory state made up by Set Due Date
    // (`setDueCard`), so it's left as it is.
    if (card.sched.state !== 2 || !card.sched.lastReview || card.suspended || card.retired || card.filteredDeck) continue;
    const days = capDays(crams, byNote.get(card.noteId), now, dayStartsAtHour);
    if (days === undefined) continue;
    const dueDay = studyDayStart(new Date(card.sched.due), dayStartsAtHour);
    const lastDay = studyDayStart(addCalendarDays(now, days), dayStartsAtHour);
    if (dueDay <= lastDay) continue;
    out.set(days, [...(out.get(days) ?? []), card]);
  }
  return out;
}

/**
 * The new cards a running cram brings into the queue, ahead of the day's ordinary new cards and over
 * the deck's daily limit (`TreeQueueInput.cramNew`), so its words are known by the day.
 *
 * - `first`: the cards to gather first today. A cram's unseen words are spread over the days left to
 *   introduce them, finishing the day before the cram (a word needs a review before the day), so a
 *   cram a day or two away takes everything now and a longer one takes its share. Today's share is
 *   `ceil((unseen + started today) / days left)`, less what was started today (`introducedToday`), and
 *   never more than `CRAM_NEW_MAX_PER_DAY` over the limit.
 * - `introduced`: the cram's cards started today, which the queue leaves out of the deck's count of new
 *   cards studied, so a cram's words are on top of the limit and don't use up the ordinary new cards.
 *
 * A word is its first card (a reverse or listening card follows its word through `reverseHold`), and a
 * skill card is never one (the cram's own rule, `addableNotes`). Cards that are suspended or retired aren't counted.
 */
export interface CramNewCards { first: Set<string>; introduced: Set<string> }

/** The most new words a cram brings in over the limit in a day: a very large cram takes its rest the next day rather than burying the day in new cards. */
export const CRAM_NEW_MAX_PER_DAY = 20;

function firstCardsOf(cards: Iterable<Card>): Map<string, Card> {
  const out = new Map<string, Card>();
  for (const c of cards) if ((c.kind === 'forward' || c.kind === 't0') && !c.suspended && !c.retired) out.set(c.noteId, c);
  return out;
}

export function cramNewCards(a: { crams: Cram[]; notes: Iterable<Note>; cards: Iterable<Card>; introducedToday: ReadonlySet<string>; now: Date; dayStartsAtHour: number }): CramNewCards {
  const out: CramNewCards = { first: new Set(), introduced: new Set() };
  const running = a.crams.filter((c) => isRunning(c, a.now, a.dayStartsAtHour)).sort((x, y) => x.date.localeCompare(y.date));
  if (!running.length) return out;
  const notes = [...a.notes];
  const firstCards = firstCardsOf(a.cards);
  for (const cram of running) {
    const left = Math.max(1, daysUntil(cram, a.now, a.dayStartsAtHour) - 1);
    const unseen: Card[] = [];
    let started = 0;
    for (const n of cramNotes(cram, notes)) {
      const card = firstCards.get(n.id);
      if (!card || isSkillNote(n)) continue;
      if (a.introducedToday.has(card.id)) { started++; out.introduced.add(card.id); } else if (card.sched.state === 0) unseen.push(card);
    }
    const today = Math.min(CRAM_NEW_MAX_PER_DAY, Math.max(0, Math.ceil((unseen.length + started) / left) - started));
    for (const card of unseen.slice(0, today)) out.first.add(card.id);
  }
  return out;
}

/** What a running cram has waiting to be started: its unseen words, and what Review offers of them today. */
export interface CramStarting {
  /** The notes whose word has never been studied (a skill card never is one). */
  unseen: Set<string>;
  /** How many Review offers today over the limit (`cramNewCards`): the number the Next card says to start. */
  offered: number;
  /** The deck most of those are in, which the Next card opens. Undefined when none are offered. */
  deck?: string;
}

/** `cram`'s words not yet started, and what is offered of them today, for its Next card and readiness. */
export function cramStarting(cram: Cram, notes: Iterable<Note>, cards: Iterable<Card>, introducedToday: ReadonlySet<string>, clock: CramClock): CramStarting {
  const all = [...notes];
  const mine = cramNotes(cram, all);
  const list = [...cards];
  const firstCards = firstCardsOf(list);
  const unseen = new Set(mine.filter((n) => !isSkillNote(n) && firstCards.get(n.id)?.sched.state === 0).map((n) => n.id));
  const { first } = cramNewCards({ crams: [cram], notes: all, cards: list, introducedToday, now: clock.now, dayStartsAtHour: clock.dayStartsAtHour });
  const counts = new Map<string, number>();
  for (const n of mine) {
    const card = firstCards.get(n.id);
    if (card && first.has(card.id)) counts.set(n.deck, (counts.get(n.deck) ?? 0) + 1);
  }
  const deck = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return { unseen, offered: first.size, deck };
}

/** Where the cram's practice stands: the readiness line's counts, of lines or of words (`practiceItems`). */
export interface CramReadiness { unit: 'line' | 'word'; total: number; solid: number; toPractice: number; unseen: number }

/**
 * For a cram practiced by its lines, lines ready and lines still to practice. Otherwise solid words,
 * words started but still to practice, and words never started: they add up to the cram's words.
 */
export function cramReadiness(cram: Cram, noteIds: string[], unseen: ReadonlySet<string>, clock: CramClock): CramReadiness {
  const items = practiceItems(cram, noteIds);
  if (items.unit === 'line') {
    const { solid, toGo } = practiceProgress(cram, items.ids, clock);
    return { unit: 'line', total: items.ids.length, solid: solid.length, toPractice: toGo.length, unseen: 0 };
  }
  const { solid, toGo } = practiceProgress(cram, noteIds, clock);
  const fresh = toGo.filter((id) => unseen.has(id)).length;
  return { unit: 'word', total: noteIds.length, solid: solid.length, toPractice: toGo.length - fresh, unseen: fresh };
}

/** The readiness line's words: "9 ready · 1 to practice · 4 new to start", or by line "6 ready · 4 to practice", leaving out a count of none. */
export function readinessText(r: CramReadiness): string {
  if (r.unit === 'line') return [`${r.solid} ready`, ...(r.toPractice ? [`${r.toPractice} to practice`] : [])].join(' · ');
  return [`${r.solid} ready`, ...(r.toPractice ? [`${r.toPractice} to practice`] : []), ...(r.unseen ? [`${r.unseen} new to start`] : [])].join(' · ');
}

/** The Read & Listen language most of the words are in, or undefined when none is. */
export function cramLanguage(notes: Note[]): Language | undefined {
  const counts = new Map<Language, number>();
  for (const n of notes) {
    const l = readerLanguageOf(n);
    if (l) counts.set(l, (counts.get(l) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/**
 * The notes Add words offers for a cram: only those in the language its words are in, plus any
 * already in it (so a stray one can still be taken out). With no language picked and no words yet
 * there is nothing to go by, so every note is offered until the first is added. A skill card is
 * never offered: it practices a pattern, not a word, so a cram's meaning-to-word practice, its
 * texts and its lesson can't use it (Review hides Cram on one for the same reason).
 */
export function addableNotes(notes: Note[], inCram: Note[], picked?: Language): Note[] {
  const language = picked ?? cramLanguage(inCram);
  const have = new Set(inCram.map((n) => n.id));
  const words = notes.filter((n) => have.has(n.id) || !isSkillNote(n));
  if (!language) return words;
  return words.filter((n) => have.has(n.id) || readerLanguageOf(n) === language);
}

/** A note's meaning as plain text: an Omnilanguage note's Meaning, else its second field. */
export function meaningOf(note: Note): string {
  const raw = isOmnilanguage(note) ? note.fields.Meaning : Object.values(note.fields)[1];
  return htmlToText(raw ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * The words a Read & Listen text can practice: those in `language` already studied (a card that
 * isn't New), since the server counts only studied words as ones it may use (`architecture.md`,
 * Practice words after studying).
 */
export function textWords(notes: Note[], cards: Iterable<Card>, language: Language): string[] {
  const studied = new Set<string>();
  for (const c of cards) if (c.sched.state !== 0) studied.add(c.noteId);
  return [...new Set(notes.filter((n) => studied.has(n.id) && readerLanguageOf(n) === language).map(headword).filter(Boolean))];
}

/** The most words an audio lesson teaches (the server's `lesson.MAX_GIVEN`). */
export const LESSON_MAX_WORDS = 15;
/** The longest word or meaning it takes (the server's `lesson.MAX_CHARS`): a longer one is left out, not sent to be refused. */
export const LESSON_MAX_CHARS = 200;

/** One note as an audio lesson takes it: its word and meaning, or undefined when it isn't in `language`, lacks either, or has one too long to send. */
export function lessonPhraseOf(note: Note, language: Language): { noteId: string; text: string; english: string } | undefined {
  if (readerLanguageOf(note) !== language) return undefined;
  const text = headword(note);
  const english = meaningOf(note);
  if (!text || !english || text.length > LESSON_MAX_CHARS || english.length > LESSON_MAX_CHARS) return undefined;
  return { noteId: note.id, text, english };
}

/** What Listen's audio lesson teaches: each word in `language` with its meaning, at most `LESSON_MAX_WORDS`, leaving out any too long to send. */
export function lessonPhrases(notes: Note[], language: Language): { noteId: string; text: string; english: string }[] {
  const phrases: { noteId: string; text: string; english: string }[] = [];
  for (const n of notes) {
    const phrase = lessonPhraseOf(n, language);
    if (phrase) phrases.push(phrase);
    if (phrases.length === LESSON_MAX_WORDS) break;
  }
  return phrases;
}

/** Whether the lesson made for the cram teaches every word and talking-point line it would teach now, and no other. */
export function lessonIsCurrent(cram: Cram, noteIds: string[], lines: string[] = []): boolean {
  if (!cram.lesson) return false;
  const made = new Set(cram.lesson.noteIds);
  const said = new Set(cram.lesson.lines ?? []);
  return made.size === noteIds.length && noteIds.every((id) => made.has(id)) && said.size === lines.length && lines.every((l) => said.has(l));
}

/**
 * The cram's words in the order its practice needs them: the ones missed in the last round, then the
 * others not solid yet (`practiceProgress`), then the solid ones, each group in the order given. An
 * audio lesson takes the first `LESSON_MAX_WORDS`, so a long cram's lesson teaches what's shakiest.
 */
export function practiceOrder(cram: Cram, notes: Note[], clock: CramClock): Note[] {
  const missed = lastMissed(cram);
  const { solid } = practiceProgress(cram, notes.map((n) => n.id), clock);
  const solidSet = new Set(solid);
  const rank = (n: Note) => (missed.has(n.id) ? 0 : solidSet.has(n.id) ? 2 : 1);
  return notes.map((n, i) => ({ n, i })).sort((a, b) => rank(a.n) - rank(b.n) || a.i - b.i).map(({ n }) => n);
}

/** How many of a lesson's phrases the talking points may take: the rest are the cram's words. */
export const LESSON_TALK_LINES = 5;

/**
 * The learner's own lines from the talking points that an audio lesson teaches, at most
 * `LESSON_TALK_LINES`: each talking point's first line to say, then each one's first answer ready,
 * then each one's first question to ask, then the rest in that order, leaving out any too long to
 * send and repeats.
 */
export function talkLessonLines(cram: Pick<Cram, 'themes'>): CramLine[] {
  const talks = cram.themes ?? [];
  const firsts = [...talks.map((t) => t.says?.[0]), ...talks.map((t) => t.expects?.[0]?.answer), ...talks.map((t) => t.questions[0])];
  const rest = talks.flatMap((t) => [...(t.says ?? []).slice(1), ...(t.expects ?? []).slice(1).map((e) => e.answer), ...t.questions.slice(1)]);
  const out: CramLine[] = [];
  for (const line of [...firsts, ...rest]) {
    if (!line?.text || !line.english || line.text.length > LESSON_MAX_CHARS || line.english.length > LESSON_MAX_CHARS) continue;
    if (out.some((l) => textKey(l.text) === textKey(line.text))) continue;
    out.push({ text: line.text, english: line.english });
    if (out.length === LESSON_TALK_LINES) break;
  }
  return out;
}

/** The cram's phrases as audio lesson lines, leaving out any too long to send, the first `LESSON_TALK_LINES`. */
export function phraseLessonLines(cram: Pick<Cram, 'phrases'>): CramLine[] {
  return (cram.phrases ?? [])
    .filter((p) => p.text && p.english && p.text.length <= LESSON_MAX_CHARS && p.english.length <= LESSON_MAX_CHARS)
    .slice(0, LESSON_TALK_LINES)
    .map((p) => ({ text: p.text, english: p.english }));
}

/** The phrases as labeled lines for a rehearsal's partner to work in (`preparedLines`). */
export const phrasePreparedLines = (cram: Pick<Cram, 'phrases'>): string[] => (cram.phrases ?? []).map((p) => `Phrase to practice: ${p.text} (${p.english})`);

/**
 * What Listen's audio lesson teaches: the talking points' lines (`talkLessonLines`), the cram's phrases (`phraseLessonLines`), then the words
 * the cram's practice needs most (`practiceOrder`), at most `LESSON_MAX_WORDS` in all.
 */
export function cramLessonPhrases(cram: Cram, notes: Note[], language: Language, clock: CramClock): { phrases: CramLine[]; noteIds: string[]; lines: string[] } {
  const lines = [...talkLessonLines(cram), ...phraseLessonLines(cram)].filter((l, i, all) => all.findIndex((x) => textKey(x.text) === textKey(l.text)) === i);
  const words = lessonPhrases(practiceOrder(cram, notes, clock), language).slice(0, LESSON_MAX_WORDS - lines.length);
  return {
    phrases: [...lines, ...words.map(({ text, english }) => ({ text, english }))],
    noteIds: words.map((w) => w.noteId),
    lines: lines.map((l) => l.text),
  };
}

/** What a lesson or a rehearsal is set in: the one talking point's title, else what the cram is for, else its first talking point's title, else its name. */
export function talkScene(cram: Pick<Cram, 'name' | 'untitled' | 'themes'>): string {
  const talks = cram.themes ?? [];
  if (talks.length === 1) return talks[0].title;
  return themeTopic(cram) || talks[0]?.title || cram.name;
}

/**
 * The topic Read a text writes about: what the cram is for (`talkScene`), or undefined for an
 * untitled cram with no talking point yet, whose stand-in name ("Thai lesson") says nothing, so
 * the caller picks an idea itself. The server's topic names are at most 150 characters.
 */
export function cramTextTopic(cram: Pick<Cram, 'name' | 'untitled' | 'themes'>): string | undefined {
  if (cram.untitled && !cram.themes?.length) return undefined;
  return talkScene(cram).replace(/\s+/g, ' ').trim().slice(0, 150) || undefined;
}

/** What a talking point (or a theme on offer) holds, as its folded card says it: "3 to say · 2 they may ask · 1 to ask". */
export function talkSummary(talk: { questions: unknown[]; expects?: unknown[] | null; says?: unknown[] | null }): string {
  const says = talk.says?.length ?? 0;
  const expects = talk.expects?.length ?? 0;
  return [...(says ? [`${says} to say`] : []), ...(expects ? [`${expects} they may ask`] : []), `${talk.questions.length} to ask`].join('\n');
}

/** The talking points as labeled lines for a rehearsal's partner to steer by (`rehearsalParams`'s `prepared`). */
export function preparedLines(cram: Pick<Cram, 'themes' | 'phrases'>): string[] {
  return [...(cram.themes ?? []).flatMap((t) => [
    `Topic: ${t.title}`,
    ...(t.says ?? []).map((l) => `You'll say: ${l.text}`),
    ...t.questions.map((q) => `You ask: ${q.text}`),
    ...(t.expects ?? []).map((e) => `They may ask you: ${e.question.text} (your answer: ${e.answer.text})`),
  ]), ...phrasePreparedLines(cram)];
}

/**
 * When a note was added, as a number to sort by (0 when it can't be told): an Anki note's id is its
 * creation time in milliseconds, and a note made in Franki carries it in base 36 before 4 random
 * characters (`frankiNoteId`).
 */
export function noteAddedAt(note: Pick<Note, 'id'>): number {
  if (/^\d+$/.test(note.id)) return Number(note.id);
  const franki = /^franki:([0-9a-z]+)[0-9a-z]{4}$/.exec(note.id);
  return franki ? parseInt(franki[1], 36) : 0;
}

/** A talking point as an older version saved it: one `story` where `says` is now. */
type OldTalk = CramTalk & { story?: CramLine };

const talkFromSaved = ({ story, ...talk }: OldTalk): CramTalk => (story && !talk.says ? { ...talk, says: [story] } : talk);

/** Turns a saved row back into a cram, or undefined when it can't be read. */
export function parseCram(json: string): Cram | undefined {
  try {
    return cramFromValue(JSON.parse(json));
  } catch {
    return undefined;
  }
}

/** A cram from a value already read (a saved row's JSON, or the collection's entry, src/anki/crams.ts), or undefined when it isn't one. */
export function cramFromValue(value: unknown): Cram | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const c = value as Partial<Cram> & { theme?: OldTalk };
  if (typeof c.id !== 'string' || typeof c.name !== 'string' || typeof c.date !== 'string' || typeof c.createdAt !== 'string') return undefined;
  // A cram saved before it could keep several themes has one `theme`, and a talking point kept before `says` has a `story`.
  const { theme, ...rest } = c;
  const themes = (Array.isArray(c.themes) ? c.themes as OldTalk[] : theme ? [theme] : undefined)?.map(talkFromSaved);
  return { ...rest, themes, language: isReaderLanguage(c.language) ? c.language : undefined, register: isRegisterLevel(c.register) ? c.register : undefined, addNew: c.addNew !== false, rounds: Array.isArray(c.rounds) ? c.rounds : [], phrases: Array.isArray(c.phrases) ? c.phrases : undefined, usedPhrases: Array.isArray(c.usedPhrases) ? c.usedPhrases : undefined, saidLines: Array.isArray(c.saidLines) ? c.saidLines : undefined, lessonNotes: typeof c.lessonNotes === 'string' ? c.lessonNotes : undefined, lastLesson: lastLessonOf(c.lastLesson) } as Cram;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The day as the screens say it: "Today", "Tomorrow", "Thursday" within the week, else "Nov 28". */
export function dayName(cram: Pick<Cram, 'date'>, now: Date, dayStartsAtHour: number): string {
  const days = daysUntil(cram, now, dayStartsAtHour);
  const d = cramDay(cram);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days > 1 && days < 7) return WEEKDAYS[d.getDay()];
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** The weekday the cram's words come up for review by (`capTarget`: the day before the lesson, or the lesson's own day when it's tomorrow): "Wednesday". */
export function reviewByDay(cram: Pick<Cram, 'date'>, now: Date, dayStartsAtHour: number): string {
  const d = cramDay(cram);
  d.setDate(d.getDate() - (daysUntil(cram, now, dayStartsAtHour) >= 2 ? 1 : 0));
  return WEEKDAYS[d.getDay()];
}

/** "Thursday, Nov 20": the date in full, for the cram's page. */
export function fullDate(cram: Pick<Cram, 'date'>): string {
  const d = cramDay(cram);
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** How many passes in a row a word has to be got the first time to count as solid: one lucky pass isn't enough. */
export const SOLID_PASSES = 2;

/**
 * How many study days a word stays solid after the pass that made it so. Lessons are a couple of days
 * apart, so a cram that close never sees a word go stale; one further out brings a word back for a
 * refresher once this many days have gone by, so the days before the lesson aren't empty.
 */
export const SOLID_FRESH_DAYS = 3;

/** What "today" is for the functions that read how fresh practice is: the moment and the study day's start hour. */
export interface CramClock { now: Date; dayStartsAtHour: number }

/** Whole study days from `iso` to `now`: 0 for a time on the same study day. */
function studyDaysSince(iso: string, clock: CramClock): number {
  const from = studyDayStart(new Date(iso), clock.dayStartsAtHour);
  const to = studyDayStart(clock.now, clock.dayStartsAtHour);
  // Rounded so a DST change's 23 or 25 hours count as one day.
  return Math.round((to.getTime() - from.getTime()) / (24 * HOUR_MS));
}

/** Whether the word was got the first time in each of the last `SOLID_PASSES` passes it was in, the latest within `SOLID_FRESH_DAYS`. */
function isSolid(cram: Cram, noteId: string, clock: CramClock): boolean {
  const passes = cram.rounds.filter((r) => r.noteIds.includes(noteId)).slice(-SOLID_PASSES);
  return passes.length === SOLID_PASSES && passes.every((r) => !r.missed.includes(noteId)) && studyDaysSince(passes[passes.length - 1].finishedAt, clock) <= SOLID_FRESH_DAYS;
}

/** Which words are solid (`isSolid`) and which are still to go, in the cram's order. */
export function practiceProgress(cram: Cram, noteIds: string[], clock: CramClock): { solid: string[]; toGo: string[] } {
  const solid: string[] = [];
  const toGo: string[] = [];
  for (const id of noteIds) (isSolid(cram, id, clock) ? solid : toGo).push(id);
  return { solid, toGo };
}

/**
 * What a practice round goes through (`practiceItems`): for a cram practiced by its lines, the lines
 * not ready yet, or every line once all are; otherwise the words not solid yet (every word once all
 * are) and every phrase, each time, since a phrase there has no solid state.
 */
export function practiceWords(cram: Cram, noteIds: string[], clock: CramClock): string[] {
  const { ids, unit } = practiceItems(cram, noteIds);
  const words = unit === 'line' ? ids : noteIds;
  const { toGo } = practiceProgress(cram, words, clock);
  const round = toGo.length ? toGo : words;
  return unit === 'line' ? round : [...round, ...(cram.phrases ?? []).map(phraseRoundId)];
}

const wordsText = (n: number) => (n === 1 ? '1 word' : `${n} words`);

const phrasesText = (n: number) => (n === 1 ? '1 phrase' : `${n} phrases`);

const linesText = (n: number) => (n === 1 ? '1 line' : `${n} lines`);

/**
 * What the Practice button says. By line: "Practice 10 lines", "Practice 4 lines" (the ones not
 * ready yet), "Practice all 10 again". By word: "Practice 14 words", "Practice 5 words", and a
 * phrase a round also goes through (each time): "Practice 14 words and 3 phrases".
 */
export function practiceLabel(cram: Cram, noteIds: string[], clock: CramClock): string {
  const { ids, unit } = practiceItems(cram, noteIds);
  const phrases = unit === 'line' ? 0 : cram.phrases?.length ?? 0;
  const items = unit === 'line' ? ids : noteIds;
  const count = unit === 'line' ? linesText : wordsText;
  const tail = phrases ? ` and ${phrasesText(phrases)}` : '';
  if (!items.length) return `Practice ${phrasesText(phrases)}`;
  const { solid, toGo } = practiceProgress(cram, items, clock);
  if (!solid.length) return `Practice ${count(items.length)}${tail}`;
  if (toGo.length) return `Practice ${count(toGo.length)}${tail}`;
  return items.length === 1 ? `Practice it again${tail}` : `Practice all ${items.length} again${tail}`;
}

/** One line on how practice is going: "6 of 10 lines ready.", "9 of 14 words ready.", or "Not practiced yet.", or for a cram
 *  with phrases and no words, "3 phrases.". */
export function practiceSummary(cram: Cram, noteIds: string[], clock: CramClock): string {
  const { ids, unit } = practiceItems(cram, noteIds);
  if (unit === 'line') {
    if (!cram.rounds.length) return 'Not practiced yet.';
    return `${practiceProgress(cram, ids, clock).solid.length} of ${linesText(ids.length)} ready.`;
  }
  if (!noteIds.length) return cram.phrases?.length ? phrasesSummary(cram.phrases.length) : 'No words yet.';
  if (!cram.rounds.length) return 'Not practiced yet.';
  const { solid } = practiceProgress(cram, noteIds, clock);
  return `${solid.length} of ${wordsText(noteIds.length)} ready.`;
}

/** What a cram's lines are: one its learner says, an answer to what they may be asked, a question they ask, or a phrase. */
export type LineKind = 'say' | 'answer' | 'ask' | 'phrase';

/**
 * One line of a cram, as Practice asks it and lesson mode checks it off (`cramLines`). Practice,
 * readiness and the wrap-up go by these once a cram has talking points, since saying the lines is
 * what the day needs; a word is practiced through the lines it's in.
 */
export interface PracticeLine {
  /** Its round id, what practice and said marks are kept by: `lineRoundId`, or `phraseRoundId` for a phrase. */
  id: string;
  kind: LineKind;
  text: string;
  english: string;
  /** The talking point it's from; none for a phrase. */
  talk?: string;
  /** For an answer: the question the other person asks. */
  question?: CramLine;
  /** A phrase's romanization, where it has one. */
  reading?: string;
  /** A phrase's verb's aspect (`CramPhrase.aspect`). */
  aspect?: Aspect;
}

/** A talking point's line's id in a practice round, which also holds notes' ids: no note id starts "line:". */
export const lineRoundId = (text: string): string => `line:${textKey(text)}`;
export const isLineRoundId = (id: string): boolean => id.startsWith('line:');
/** A phrase's id in a practice round: no note id starts "phrase:". */
export const phraseRoundId = (phrase: Pick<CramPhrase, 'text'>): string => `phrase:${textKey(phrase.text)}`;

/**
 * Every line of the cram, in order: each talking point's lines to say, its answers ready (with the
 * question each answers) and its questions to ask, then the phrases. A line with no text or no
 * English is left out, and a line already listed (the same text twice) is listed once.
 */
export function cramLines(cram: Pick<Cram, 'themes' | 'phrases'>): PracticeLine[] {
  const out: PracticeLine[] = [];
  const seen = new Set<string>();
  const add = (line: PracticeLine) => {
    if (!line.text?.trim() || !line.english?.trim() || seen.has(line.id)) return;
    seen.add(line.id);
    out.push(line);
  };
  for (const t of cram.themes ?? []) {
    for (const l of t.says ?? []) add({ id: lineRoundId(l.text), kind: 'say', text: l.text, english: l.english, talk: t.title });
    for (const e of t.expects ?? []) add({ id: lineRoundId(e.answer.text), kind: 'answer', text: e.answer.text, english: e.answer.english, talk: t.title, question: e.question });
    for (const q of t.questions) add({ id: lineRoundId(q.text), kind: 'ask', text: q.text, english: q.english, talk: t.title });
  }
  for (const p of cram.phrases ?? []) add({ id: phraseRoundId(p), kind: 'phrase', text: p.text, english: p.english, ...(p.reading ? { reading: p.reading } : {}), ...(p.aspect ? { aspect: p.aspect } : {}) });
  return out;
}

/** The line a round id names, or undefined when it was taken out after the round began. */
export const lineOfRoundId = (cram: Pick<Cram, 'themes' | 'phrases'>, id: string): PracticeLine | undefined => cramLines(cram).find((l) => l.id === id);

/** Whether the cram has a talking point with a line in it, which makes it one practiced by its lines. */
export const hasTalkLines = (cram: Pick<Cram, 'themes' | 'phrases'>): boolean => cramLines(cram).some((l) => l.kind !== 'phrase');

/**
 * What the cram's practice goes by. Once it has talking points, its lines (phrases among them): its
 * words are practiced through the lines they're in, and a word no line uses gets its review before
 * the day like any word of the cram. Otherwise its words (`unit` 'word'), as a cram with no talking
 * points has nothing else to say.
 */
export function practiceItems(cram: Pick<Cram, 'themes' | 'phrases'>, noteIds: string[]): { ids: string[]; unit: 'line' | 'word' } {
  const lines = cramLines(cram);
  return lines.some((l) => l.kind !== 'phrase') ? { ids: lines.map((l) => l.id), unit: 'line' } : { ids: noteIds, unit: 'word' };
}

/**
 * Whether the cram has anything for Practice to ask: its lines, or for a cram practiced by word its
 * words or phrases. The one check the Next card, its text and the page all use, so none offers
 * Practice where another hides it.
 */
export function hasPractice(cram: Pick<Cram, 'themes' | 'phrases'>, noteIds: string[]): boolean {
  return practiceItems(cram, noteIds).ids.length > 0 || (cram.phrases?.length ?? 0) > 0;
}

/** Whether a line was checked off as said in the lesson: a question in its talk's `asked`, a phrase in `usedPhrases`, the rest in `saidLines`. */
export function lineSaid(cram: Pick<Cram, 'themes' | 'usedPhrases' | 'saidLines'>, line: PracticeLine): boolean {
  if (line.kind === 'ask') return !!cram.themes?.find((t) => t.title === line.talk)?.asked?.some((a) => textKey(a) === textKey(line.text));
  if (line.kind === 'phrase') return (cram.usedPhrases ?? []).includes(textKey(line.text));
  return (cram.saidLines ?? []).includes(line.id);
}

/** The cram with a line checked off as said, or back, kept where `lineSaid` reads it. */
export function withLineSaid(cram: Cram, line: PracticeLine, said: boolean): Cram {
  if (line.kind === 'ask' && line.talk) {
    const unmarked = { ...cram, themes: (cram.themes ?? []).map((t) => (t.title === line.talk ? { ...t, asked: (t.asked ?? []).filter((a) => textKey(a) !== textKey(line.text)) } : t)) };
    return said ? withTalkAsked(unmarked, line.talk, line.text, true) : unmarked;
  }
  if (line.kind === 'phrase') {
    const rest = (cram.usedPhrases ?? []).filter((k) => k !== textKey(line.text));
    return { ...cram, usedPhrases: said ? [...rest, textKey(line.text)] : rest };
  }
  const rest = (cram.saidLines ?? []).filter((id) => id !== line.id);
  return { ...cram, saidLines: said ? [...rest, line.id] : rest };
}

/** How many of the cram's lines were checked off as said, of how many. */
export function linesSaid(cram: Cram): { said: number; total: number } {
  const lines = cramLines(cram);
  return { said: lines.filter((l) => lineSaid(cram, l)).length, total: lines.length };
}

/**
 * What a finished cram's lesson came to, as its page and the list of crams say it: "7 of 10 lines
 * said." for one practiced by its lines, else "9 of 14 words used." (its phrases counted with them:
 * "10 of 16 words and phrases used."), and how many weren't.
 */
export function finishedCounts(cram: Cram): { text: string; left: number } {
  if (hasTalkLines(cram)) {
    const { said, total } = linesSaid(cram);
    return { text: `${said} of ${total} ${total === 1 ? 'line' : 'lines'} said.`, left: total - said };
  }
  const phrases = cram.phrases ?? [];
  const phrasesUsed = phrases.filter((p) => (cram.usedPhrases ?? []).includes(textKey(p.text))).length;
  const words = (cram.used?.length ?? 0) + (cram.unused?.length ?? 0);
  const used = (cram.used?.length ?? 0) + phrasesUsed;
  const total = words + phrases.length;
  const what = !phrases.length ? (total === 1 ? 'word' : 'words') : !words ? (total === 1 ? 'phrase' : 'phrases') : 'words and phrases';
  // Phrases are said, as lines are; a word is used.
  return { text: `${used} of ${total} ${what} ${words ? 'used' : 'said'}.`, left: total - used };
}

/**
 * What of the cram wasn't said at the lesson, for the next one to take (`carryOver`): each talking
 * point with only its lines not said, answers not given and questions not asked (none where all
 * were), and the phrases not used.
 */
export function leftoverOf(cram: Cram): { talks: CramTalk[]; phrases: CramPhrase[] } {
  const said = (kind: LineKind, text: string, talk?: string) => lineSaid(cram, { id: kind === 'phrase' ? phraseRoundId({ text }) : lineRoundId(text), kind, text, english: '', talk });
  const talks: CramTalk[] = [];
  for (const t of cram.themes ?? []) {
    const says = (t.says ?? []).filter((l) => !said('say', l.text, t.title));
    const expects = (t.expects ?? []).filter((e) => !said('answer', e.answer.text, t.title));
    const questions = t.questions.filter((q) => !said('ask', q.text, t.title));
    if (!says.length && !expects.length && !questions.length) continue;
    talks.push({ title: t.title, questions, ...(says.length ? { says } : {}), ...(expects.length ? { expects } : {}), ...(t.unknown?.length ? { unknown: t.unknown } : {}) });
  }
  const phrases = (cram.phrases ?? []).filter((p) => !said('phrase', p.text));
  return { talks, phrases };
}

/** The practice line of a cram that has phrases and no words: "3 phrases.". */
export const phrasesSummary = (n: number): string => `${phrasesText(n)}.`;

/** A word's text as compared: one form of Unicode, spaces collapsed, ignoring case. */
export const textKey = (text: string) => text.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

/** The cards asked of Claude for the cram that aren't in it yet: no note of the cram has the word. */
export function pendingRequests(cram: Cram, inCram: Note[]): CramRequest[] {
  const have = new Set(inCram.map((n) => textKey(headword(n))));
  return (cram.requested ?? []).filter((r) => !have.has(textKey(r.text)));
}

/** What the cram's talking points are angles on: its name, or nothing for an untitled cram, whose stand-in name says nothing about the lesson. */
export const themeTopic = (cram: Pick<Cram, 'name' | 'untitled'>): string => (cram.untitled ? '' : cram.name);

/**
 * The cram with talking points kept after the ones it has (a theme with the same title replaces
 * its earlier copy), named after the first of them when it had only a stand-in name.
 */
export function withThemes(cram: Cram, talks: CramTalk[]): Cram {
  if (!talks.length) return cram;
  const titles = new Set(talks.map((t) => t.title));
  const themes = [...(cram.themes ?? []).filter((t) => !titles.has(t.title)), ...talks];
  if (!cram.untitled) return { ...cram, themes };
  const { untitled: _, ...rest } = cram;
  return { ...rest, name: talks[0].title, themes };
}

/** The name a cram started with no name has until a talking point names it: "Thai lesson", or "Lesson" in no language. */
export const standInName = (languageName: string | undefined): string => (languageName ? `${languageName} lesson` : 'Lesson');

/** The cram without a talking point (by its title). */
export const withoutTalk = (cram: Cram, title: string): Cram => ({ ...cram, themes: (cram.themes ?? []).filter((t) => t.title !== title) });

/** The cram with one of a talking point's lines to say replaced (an edit of the learner's own): the words it marked as unknown no longer apply. */
export function withTalkLine(cram: Cram, title: string, index: number, line: CramLine): Cram {
  return {
    ...cram,
    themes: (cram.themes ?? []).map((t) => {
      if (t.title !== title || !t.says?.[index]) return t;
      const { unknown: _, ...rest } = t;
      return { ...rest, says: t.says.map((l, i) => (i === index ? line : l)) };
    }),
  };
}

/** The cram with one of a talking point's questions checked off as asked in the lesson, or back. */
export function withTalkAsked(cram: Cram, title: string, text: string, asked: boolean): Cram {
  return {
    ...cram,
    themes: (cram.themes ?? []).map((t) => {
      if (t.title !== title) return t;
      const rest = (t.asked ?? []).filter((x) => x !== text);
      return { ...t, asked: asked ? [...rest, text] : rest };
    }),
  };
}

/** The cram with a card asked for (a second ask for the same word is kept once). */
export function withRequest(cram: Cram, request: CramRequest): Cram {
  const rest = (cram.requested ?? []).filter((r) => textKey(r.text) !== textKey(request.text));
  return { ...cram, requested: [...rest, request] };
}

/** The cram without a card asked for (given up on, or deleted in the queue). */
export const withoutRequest = (cram: Cram, text: string): Cram => ({ ...cram, requested: (cram.requested ?? []).filter((r) => textKey(r.text) !== textKey(text)) });

/** The cram with a question to ask added at the end, or undefined when it's empty or already there. */
export function withQuestion(cram: Cram, text: string, id: string): Cram | undefined {
  const clean = text.replace(/\s+/g, ' ').trim();
  const have = cram.questions ?? [];
  if (!clean || have.some((q) => textKey(q.text) === textKey(clean))) return undefined;
  return { ...cram, questions: [...have, { id, text: clean }] };
}

/** The cram with a question checked off as asked, or back. */
export const withQuestionAsked = (cram: Cram, id: string, asked: boolean): Cram => ({
  ...cram,
  questions: (cram.questions ?? []).map((q) => (q.id === id ? { ...q, asked } : q)),
});

export const withoutQuestion = (cram: Cram, id: string): Cram => ({ ...cram, questions: (cram.questions ?? []).filter((q) => q.id !== id) });

/** The cram with something typed during the lesson kept (a repeat is kept once), or undefined when it's empty or already there. */
export function withCapture(cram: Cram, text: string): Cram | undefined {
  const clean = text.replace(/\s+/g, ' ').trim();
  const have = cram.captured ?? [];
  if (!clean || have.some((c) => textKey(c) === textKey(clean))) return undefined;
  return { ...cram, captured: [...have, clean] };
}

export const withoutCapture = (cram: Cram, text: string): Cram => ({ ...cram, captured: (cram.captured ?? []).filter((c) => textKey(c) !== textKey(text)) });

/**
 * The notes that match what's typed in Add, best first: the word itself, then a word starting with
 * it, then a meaning with it as a whole word ("again" finds "Could you say that again?"), then
 * either containing it. Ignores case; at most `limit`.
 */
export function searchNotes(notes: Note[], query: string, limit: number): Note[] {
  const q = textKey(query);
  if (!q) return [];
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const wholeWord = new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'u');
  const scored: { note: Note; score: number; added: number }[] = [];
  for (const note of notes) {
    const word = textKey(headword(note));
    const meaning = textKey(meaningOf(note));
    const score = word === q ? 0 : word.startsWith(q) ? 1 : wholeWord.test(meaning) ? 2 : word.includes(q) || meaning.includes(q) ? 3 : -1;
    if (score >= 0) scored.push({ note, score, added: noteAddedAt(note) });
  }
  return scored.sort((a, b) => a.score - b.score || b.added - a.added).slice(0, limit).map((s) => s.note);
}

/** The days a new cram offers as chips: Today, Tomorrow, then the next three by weekday ("Mon"), as `YYYY-MM-DD` study days. */
export function dayChoices(now: Date, dayStartsAtHour: number): { label: string; date: string }[] {
  const today = studyDayStart(now, dayStartsAtHour);
  return [0, 1, 2, 3, 4].map((n) => {
    const day = addCalendarDays(today, n);
    return { label: n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : WEEKDAYS[day.getDay()].slice(0, 3), date: dayKeyOf(day) };
  });
}

/** The language a new cram starts in: the one picked for the cram made last, else the one most of its words are in. */
export function lastCramLanguage(crams: Cram[], notes: Iterable<Note>): Language | undefined {
  const all = [...notes];
  for (const c of [...crams].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const l = cramLanguageOf(c, all);
    if (l) return l;
  }
  return undefined;
}

/** The most words "missed lately" brings into a cram at once: the cram's sheet and its page both stop here. */
export const MISSED_MAX = 10;

/** The words missed lately (Trouble's "Missed lately", most missed first) in `language`, as note ids, leaving out `except`. */
export function missedLately(rows: { note: Note; misses: number }[], language: Language, except: Iterable<string> = []): string[] {
  const skip = new Set(except);
  const misses = new Map<string, number>();
  for (const { note, misses: n } of rows) {
    if (skip.has(note.id) || readerLanguageOf(note) !== language) continue;
    misses.set(note.id, (misses.get(note.id) ?? 0) + n);
  }
  return [...misses.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/**
 * The cram once cards were asked of Claude for words jotted down in the lesson (Make cards for all):
 * each word asked for is shown as being written (`withRequest`) and its jotting is taken off the
 * list. Given the cram as it is now, after the request came back, so a word jotted or a question
 * checked meanwhile is kept, and a jotting already taken off stays off.
 */
export function afterCardsAsked(cram: Cram, asked: { capture: string; word: CramRequest }[]): Cram {
  let next = cram;
  for (const { capture, word } of asked) next = withoutCapture(withRequest(next, word), capture);
  return next;
}

/** What the cram's Next card asks for today (`cramNextStep`). */
export type CramStepKind = 'plan' | 'start' | 'practice' | 'listen' | 'rehearse' | 'lesson' | 'finish' | 'done';

export interface CramStep {
  kind: CramStepKind;
  /** On the lesson's day: words are still to practice, so Practice is offered beside Start the lesson. */
  practiceToo?: boolean;
  /** Once today's step is done: what tomorrow's is. */
  tomorrow?: CramStepKind;
  /** For `start`: how many new words Review offers today, over the daily limit. */
  starting?: number;
  /** For `start`: words or phrases are there to practice too, so Practice is offered beside it. */
  alsoPractice?: boolean;
}

/** What can be offered: Listen needs Read & Listen to make lessons in the cram's language, Rehearse needs Read & Listen. */
export interface CramStepOptions {
  canListen: boolean;
  canRehearse: boolean;
  /** How many of the cram's new words Review offers today (`CramStarting.offered`). Required, so every caller decides. */
  newToStart: number;
}

/** Practice rounds finished during the study day that `now` is in. */
const practicedOn = (cram: Cram, now: Date, dayStartsAtHour: number): boolean => {
  const today = studyDayKey(now, dayStartsAtHour);
  return cram.rounds.some((r) => !r.partial && studyDayKey(new Date(r.finishedAt), dayStartsAtHour) === today);
};

/** The day's step by days left, once practice is out of the way: Listen two days out, Rehearse the day before. */
function stepForDays(days: number, can: CramStepOptions): CramStepKind | undefined {
  if (days === 0) return 'lesson';
  if (days === 1) return can.canRehearse ? 'rehearse' : can.canListen ? 'listen' : undefined;
  if (days === 2) return can.canListen ? 'listen' : can.canRehearse ? 'rehearse' : undefined;
  return undefined;
}

/**
 * The one thing the cram's Next card (its page, and its card on Today) asks for today. Nothing planned
 * yet (no word, phrase, talking point, question or card being written): plan. Once the day is over: check off the words used. On the day: start the lesson. Otherwise
 * practice comes first, while a word isn't solid (or nothing has been practiced) and no round was
 * done today; then Listen two days out and Rehearse the day before, each until it's been opened
 * today; then done for today, with tomorrow's step. `noteIds` are the cram's words.
 */
export function cramNextStep(cram: Cram, noteIds: string[], now: Date, dayStartsAtHour: number, can: CramStepOptions): CramStep {
  if (isAwaitingFinish(cram, now, dayStartsAtHour) || cram.finishedAt) return { kind: 'finish' };
  const phrases = cram.phrases?.length ?? 0;
  if (!noteIds.length && !phrases && !cram.themes?.length && !cram.questions?.length && !cram.requested?.length) return { kind: 'plan' };
  const today = studyDayKey(now, dayStartsAtHour);
  const days = daysUntil(cram, now, dayStartsAtHour);
  const items = practiceItems(cram, noteIds);
  const toGo = practiceProgress(cram, items.unit === 'line' ? items.ids : noteIds, { now, dayStartsAtHour }).toGo.length;
  const practiced = practicedOn(cram, now, dayStartsAtHour);
  const anything = hasPractice(cram, noteIds);
  // New words come first, before the lesson's own day: a word met for the first time then has no review after it.
  if (days > 0 && can.newToStart > 0) return { kind: 'start', starting: can.newToStart, alsoPractice: anything };
  if (days === 0) return { kind: 'lesson', practiceToo: anything && !practiced && (toGo > 0 || !cram.rounds.length) };
  if (anything && !practiced && (toGo > 0 || !cram.rounds.length)) return { kind: 'practice' };
  const step = stepForDays(days, can);
  if (step === 'listen' && cram.listenedOn !== today) return { kind: 'listen' };
  if (step === 'rehearse' && cram.rehearsedOn !== today) return { kind: 'rehearse' };
  // Something is planned by now (a question, a card being written), so tomorrow is never Plan.
  const tomorrow = stepForDays(days - 1, can) ?? (anything ? 'practice' : undefined);
  return { kind: 'done', tomorrow };
}

/** The four stages a cram's page shows above its Next card. */
export type CramStage = 'plan' | 'prepare' | 'lesson' | 'wrap';

/** Which stage a step belongs to. */
export const stageOf = (step: CramStep): CramStage => (step.kind === 'plan' ? 'plan' : step.kind === 'lesson' ? 'lesson' : step.kind === 'finish' ? 'wrap' : 'prepare');

/**
 * What the lesson day's card says the lesson has, as lesson mode shows it: "1 talking point, 10 lines."
 * for a cram practiced by its lines (its phrases among them, and no words, which lesson mode doesn't
 * show), else "1 question about Thai, 2 phrases, 14 words.", leaving out what it has none of.
 */
export function lessonContents(cram: Pick<Cram, 'themes' | 'questions' | 'phrases'>, words: number, languageName: string | undefined): string {
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const about = languageName ?? 'the language';
  const talks = cram.themes?.length ?? 0;
  const questions = cram.questions?.length ?? 0;
  const phrases = cram.phrases?.length ?? 0;
  const lines = practiceItems(cram, []).unit === 'line' ? cramLines(cram).length : 0;
  const parts = [
    ...(talks ? [count(talks, 'talking point', 'talking points')] : []),
    ...(questions ? [count(questions, `question about ${about}`, `questions about ${about}`)] : []),
    ...(lines ? [count(lines, 'line', 'lines')] : [
      ...(phrases ? [count(phrases, 'phrase', 'phrases')] : []),
      ...(words ? [count(words, 'word', 'words')] : []),
    ]),
  ];
  return parts.length ? `${parts.join(', ')}.` : 'Nothing planned for it.';
}

/** What a step is called when it's tomorrow's ("Tomorrow: Rehearse with Claude."). */
const STEP_NAMES: Record<CramStepKind, string> = {
  plan: 'Plan the lesson', start: 'Start new words', practice: 'Practice', listen: 'Listen to your lesson', rehearse: 'Rehearse with Claude', lesson: 'The lesson', finish: 'Check off the words you used', done: 'Practice',
};

/** What the Next card says: a headline, a line under it, its button (none for Listen, whose own row is the button) and a second one. */
export interface CramStepText { headline: string; help: string; action?: string; secondary?: string }

/** The Next card's words for `step` (`cramNextStep`). The page and Today's card both show them. */
export function cramStepText(step: CramStep, cram: Cram, noteIds: string[], languageName: string | undefined, clock: CramClock): CramStepText {
  const anything = hasPractice(cram, noteIds);
  const byLine = practiceItems(cram, noteIds).unit === 'line';
  switch (step.kind) {
    case 'plan':
      return { headline: 'Plan the lesson', help: 'Say what you want to talk about, then pick its words. About 3 minutes.', action: 'Plan' };
    case 'start': {
      const n = step.starting ?? 0;
      return {
        headline: `Start ${n} new ${n === 1 ? 'word' : 'words'}`,
        help: "They come first in today's reviews, on top of your daily limit, so you see each one again before the lesson.",
        action: 'Open the deck',
        ...(step.alsoPractice ? { secondary: practiceLabel(cram, noteIds, clock) } : {}),
      };
    }
    case 'practice':
      return {
        headline: practiceLabel(cram, noteIds, clock),
        help: byLine
          ? cram.rounds.length
            ? `${practiceSummary(cram, noteIds, clock)} Lines you missed come first.`
            : "Say your lines, answer what they may ask, and ask your questions. A line is ready after you get it right first try in two rounds in a row."
          : noteIds.length && cram.rounds.length
            ? `${practiceSummary(cram, noteIds, clock)} Words you missed come first.`
            : "Words you miss come first. A word is ready after you get it right first try in two rounds in a row.",
        action: 'Practice',
      };
    case 'listen':
      return { headline: 'Listen to your lesson', help: `Your talking points and words, asked in English with a pause to answer${languageName ? ` in ${languageName}` : ''}.` };
    case 'rehearse':
      return {
        headline: 'Rehearse with Claude',
        help: cram.themes?.length ? `Claude asks about ${talkScene(cram)}, and you try your answers.` : 'Talk it through with Claude, using your words.',
        action: 'Rehearse',
      };
    case 'lesson':
      return { headline: 'Lesson today', help: lessonContents(cram, noteIds.length, languageName), action: 'Start the lesson', ...(step.practiceToo ? { secondary: practiceLabel(cram, noteIds, clock) } : {}) };
    case 'finish':
      return byLine
        ? { headline: 'How did it go?', help: "Check off the lines you said. The ones you didn't say go into your next cram.", action: 'Check off lines' }
        : { headline: 'How did it go?', help: 'Check off the words you used. The rest go into your next cram.', action: 'Check off words' };
    case 'done':
      return { headline: 'Done for today', help: step.tomorrow ? `Tomorrow: ${STEP_NAMES[step.tomorrow]}.` : 'Nothing more to do today.', ...(anything ? { secondary: 'Practice again' } : {}) };
  }
}
