// Today's plan (docs/read-and-listen/architecture.md, "Today's plan"): Today's one list of what to do,
// picked from everything Franki has, sized to the time set, in one language, and ticked off from what
// Franki already records. Reviews come first, they and new words timed at the learner's own pace (`studyPace`, src/core/dailyGoal.ts),
// then a running cram's step in the language; when they'd fill the time, new words wait. Then new words, with room
// saved before they're counted for one thing to take in (a text, a video or podcast, an easy text to listen to
// before its words show (byEar.ts), or a Your words lesson), or a backlog of new words would fill every day, and one thing to produce (a drill from what's been missed, a Situations scene, Just
// talk or a One-minute talk, or a journal entry), rotating day by day so the same kind doesn't come up every time; a weekly test due this
// week (weeklyTest.ts) takes that place until it's taken. A cram's step is due
// like reviews, so the time set never leaves it out. Grammar is in the reviews: a point is a card
// (grammarCards.ts). It took the place of Daily extras and the cram's own card on Today (30 November
// 2026). A part of a course unit's check that was missed takes the drill's place until it's passed (unitCheck.ts), and a
// course unit gives Read, Listen and a scene's turn of Speak their text, lesson and scene (`PlanOffer.unit`).
// It is only ever in a language being learned; one being maintained (src/core/maintaining.ts) comes in as an easy text of
// its own every two weeks (`PlanState.easy`), beside the day's plan. The thing to take in and the thing to produce can
// each be swapped for another, or skipped for the day (planSwap.ts).
// Pure, so it's tested; it never moves a card's schedule.
import { studyDayKey } from '../core/day';
import type { DeckTotals } from '../core/deckTotals';
import { EASY_TEXT_WORDS, type EasyTextInput, type Maintaining } from '../core/maintaining';
import type { Language } from '../reader/api';
import { LANGUAGE_ORDER } from '../reader/languages';
import { languageOfDeck } from './skills';
import { CHECK_PARTS, PART_NAMES, type CheckPart } from './unitCheck';

export type PlanKind = 'reviews' | 'cram' | 'new' | 'read' | 'watch' | 'ear' | 'listen' | 'drill' | 'speak' | 'write' | 'test';
/** The kinds the learner can leave out (Today's plan settings); reviews and new words are always offered, and the weekly test has settings of its own. */
export type ChoiceKind = Exclude<PlanKind, 'reviews' | 'new' | 'test'>;
export const CHOICE_KINDS: readonly ChoiceKind[] = ['cram', 'read', 'watch', 'ear', 'listen', 'drill', 'speak', 'write'];
// In this order, so the two that come from the shelf aren't followed by both kinds of listening.
export const TAKE_IN = ['read', 'ear', 'watch', 'listen'] as const satisfies readonly ChoiceKind[];
export const PRODUCE: readonly ChoiceKind[] = ['drill', 'speak', 'write'];

export const PLAN_MINUTES = [15, 30, 45, 60] as const;
export type PlanMinutes = (typeof PLAN_MINUTES)[number];

export interface PlanPrefs {
  on: boolean;
  minutes: PlanMinutes;
  /** 'auto': the language with the most to do today. */
  language: Language | 'auto';
  kinds: Record<ChoiceKind, boolean>;
}

export const DEFAULT_PLAN_PREFS: PlanPrefs = {
  on: true,
  minutes: 30,
  language: 'auto',
  kinds: { cram: true, read: true, watch: true, ear: true, listen: true, drill: true, speak: true, write: true },
};

/**
 * About how long things take, for sizing the day. A review's and a new word's times are the learner's own (`PlanOffer`).
 * A new grammar point's card opens with its lesson, then four sentences: about two minutes, not a new word's seconds.
 */
export const SECONDS_PER_LESSON = 120;
const MINUTES: Record<'cram' | 'drill' | 'speak' | 'write' | 'talk' | 'lesson' | 'unitRead', number> = { cram: 5, drill: 3, speak: 8, write: 8, talk: 5, lesson: 10, unitRead: 5 };
/** Less time left than this, and nothing more is added. Also the most that's saved for the thing to take in before new words are counted: a longer episode runs over, as it always could. */
const ROOM_TO_TAKE_IN = 5;
const ROOM_TO_PRODUCE = 3;

/** A playlist's video with no text yet, as Watch needs it to play from its list: `list` is the playlist's id. */
export interface PlanVideo { id: string; title: string; channel: string; list: string }

export interface PlanItem {
  kind: PlanKind;
  title: string;
  detail: string;
  minutes: number;
  /** What it opens beyond its kind: a text's id (a video's or an episode's too), a drill's tool, a cram's id. A Read item in a plan kept from before it had one opens the Read tab. */
  ref?: string;
  /** Something to watch that isn't prepared for reading along, so it has no text to name in `ref`. */
  video?: PlanVideo;
  /** New words: how many of the day's new cards are left once the ones it asks for are done. Absent: none, it asks for all of them. */
  leaves?: number;
  /** Only on a maintained language's easy text, which isn't in the plan's language. */
  language?: Language;
  /** When the learner put it there in place of the day's own pick (planSwap.ts). Only what's done after that checks it off, and it's kept when the plan is made again during the day. */
  chosen?: number;
  /** Skipped for the day: it stays in the row, and its minutes come off the plan's. Doing it after all checks it off. */
  skipped?: boolean;
  done?: boolean;
}

/** A text on the shelf, and a video's or a podcast episode's there. */
export interface ReadOffer { id: number; title: string; minutes: number; coverage: number }
export interface WatchOffer { id: number; title: string; minutes: number; what: 'video' | 'podcast' }

/** What's on offer today, for the planner to pick from; a kind without one isn't available. */
export interface PlanOffer {
  /** The language's deck: due reviews and new cards left today. */
  due: number;
  fresh: number;
  /** How many of `fresh` are a grammar point's card (`newLessons`), which take `SECONDS_PER_LESSON` each. They are counted first: the queue gathers skill cards with the rest, and the estimate should not come up short. */
  lessons?: number;
  /** How long a review takes the learner in this deck, and a new word in all (`studyPace`). */
  secondsPerReview: number;
  secondsPerNew: number;
  read?: ReadOffer;
  watch?: WatchOffer;
  /** The easy text waiting to be listened to (`Api.earText`): none in Quiet mode, or until one is written. */
  ear?: { id: number; title: string; minutes: number };
  /** A Your words lesson. */
  listen?: { words: number; minutes: number };
  /** A drill, with why: what was missed in it lately, or none. */
  drill?: { tool: string; title: string; missed: boolean };
  /** The week's focus, chosen on the weekly review (src/core/week.ts): its drill comes first. */
  focus?: { label: string };
  /** A part of a course unit's check that was missed (src/tools/unitCheck.ts, `missedPart`): it takes the drill's place, before the focus. */
  check?: { unit: number; unitId: string; part: CheckPart };
  speak?: boolean;
  write?: boolean;
  /** Today's One-minute talk (src/reader/talk.ts), done or not, when it can be given: Read & Listen is on and the phone can hear the language. `waiting` when its topic is under way or has come back (`talkIsWaiting`). */
  talk?: { title: string; detail: string; waiting: boolean };
  /** The language's course (src/tools/courses.ts): the unit its new words come from (counted from 1), and how many of today's new cards are its words (`DeckRow.fromCourse`). */
  course?: { unit: number; words: number };
  /** A running cram in the language (or one whose day is over, until it's finished): its step is an item. */
  cram?: { id: string; name: string };
  /**
   * The language's course unit for the day (`planUnit`, counted from 1), when Read & Listen is on: the plan's Listen, Read and
   * Speak come from it. `open` once its words and grammar are in Review (`unitMet`), before which its audio lesson and scene aren't offered. `lesson` when its audio lesson hasn't been heard yet; `read` when enough of its words are
   * being studied for a text (`UNIT_READ_WORDS`).
   */
  unit?: { number: number; id: string; scene: string; open: boolean; lesson: boolean; read: boolean };
  /** The language's weekly test, when it's this week's and not taken yet (src/tools/weeklyTest.ts): it takes the day's drill, Speak or Write's place. */
  test?: { questions: number; minutes: number };
}

/** Words of a unit being studied before the plan's Read is a text with them, rather than one from the shelf. */
export const UNIT_READ_WORDS = 3;

/** The day's plan as kept for the study day, so the list holds still once made. */
export interface SavedPlan {
  day: string;
  language: Language;
  minutes: number;
  /** The week's focus it was made with, so choosing one makes the day's plan again. */
  focus?: string;
  /** The cram it was made with, so starting one makes the day's plan again. */
  cram?: string;
  /** The week whose weekly test it was made knowing about, so turning the test on makes the day's plan again. */
  test?: string;
  items: PlanItem[];
}

/** A drill item's `ref` when it's the week's focus, whose drill the weekly review's focus names. */
export const FOCUS_REF = 'focus';

/** A Speak item's `ref` when it's the One-minute talk. */
export const TALK_REF = 'talk';

const CHECK_REF = 'check:';
const UNIT_REF = 'unit:';

/** A Listen, Read or Speak item's `ref` when it comes from a course unit: the unit's id. */
export const unitRef = (unitId: string): string => `${UNIT_REF}${unitId}`;

/** The unit a course item's `ref` names, or undefined for any other ref. */
export const parseUnitRef = (ref: string | undefined): string | undefined => (ref?.startsWith(UNIT_REF) && ref.length > UNIT_REF.length ? ref.slice(UNIT_REF.length) : undefined);

/** A drill item's `ref` when it's a missed part of a unit check: the unit's id and the part. */
export const checkRef = (unitId: string, part: CheckPart): string => `${CHECK_REF}${unitId}:${part}`;

/** The unit and part a check item's `ref` names, or undefined for any other ref. */
export function parseCheckRef(ref: string | undefined): { unitId: string; part: CheckPart } | undefined {
  if (!ref?.startsWith(CHECK_REF)) return undefined;
  const [unitId, part] = ref.slice(CHECK_REF.length).split(':');
  const found = CHECK_PARTS.find((p) => p === part);
  return unitId && found ? { unitId, part: found } : undefined;
}

/** A maintained language's easy text, as Today's plan brought it on `day`. */
export interface EasyText { day: string; language: Language; id: number; title: string; minutes: number; /** Skipped for that day (`PlanItem.skipped`). It isn't heard, so its turn comes round again the next day. */ skipped?: boolean }

export interface PlanState {
  saved?: SavedPlan;
  /** Each study day's outcome, for the week's dots: all done, or part. Kept for a fortnight. */
  days: Record<string, 'all' | 'part'>;
  /** The easy text of a language being maintained (src/core/maintaining.ts), kept for the study day it was brought on. */
  easy?: EasyText;
  /** When a lesson was last heard, a scene played, an entry written, by `${kind}|${language}`. */
  done: Record<string, number>;
}

export const EMPTY_PLAN_STATE: PlanState = { days: {}, done: {} };

/**
 * The language to plan in: the chosen one when it has a deck, else the one with the most due, then new.
 * `planned` is the language of the plan already made today, which stays the day's: answering its cards
 * would otherwise leave another language with more due, and start the plan again in that one.
 */
export function pickLanguage(prefs: PlanPrefs, languages: readonly { language: Language; due: number; fresh: number }[], planned: Language | null): Language | null {
  if (!languages.length) return null;
  const learning = (l: Language) => languages.some((x) => x.language === l);
  if (prefs.language !== 'auto' && learning(prefs.language)) return prefs.language;
  if (planned && learning(planned)) return planned;
  const order = (l: Language) => LANGUAGE_ORDER.indexOf(l);
  return [...languages].sort((a, b) => b.due - a.due || b.fresh - a.fresh || order(a.language) - order(b.language))[0].language;
}

/** Which of `choices` comes up on day `dayNumber`: each in turn, so none comes up every day. */
const rotate = <T>(choices: readonly T[], dayNumber: number): T | undefined => (choices.length ? choices[((dayNumber % choices.length) + choices.length) % choices.length] : undefined);

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// Each kind of item as the plan says it, one function a kind, so the choices in a swap (planSwap.ts) are said the same way.

/** A text to read. `detail` in place of how much of it is known, for a series' next episode. */
export const readItem = (read: ReadOffer, detail = `A text you'd understand ${Math.round(read.coverage * 100)}% of`): PlanItem => ({ kind: 'read', title: `Read: ${read.title}`, detail, minutes: read.minutes, ref: String(read.id) });
export const watchItem = (watch: WatchOffer): PlanItem => ({ kind: 'watch', title: `${watch.what === 'podcast' ? 'Listen' : 'Watch'}: ${watch.title}`, detail: `A ${watch.what} on Listen`, minutes: watch.minutes, ref: String(watch.id) });
export const earItem = (ear: NonNullable<PlanOffer['ear']>): PlanItem => ({ kind: 'ear', title: `Listen: ${ear.title}`, detail: 'An easy text, by ear first', minutes: ear.minutes, ref: String(ear.id) });
export const wordsItem = (listen: NonNullable<PlanOffer['listen']>): PlanItem => ({ kind: 'listen', title: 'Listen: Your words', detail: `A lesson of ${plural(listen.words, 'word', 'words')} from your deck`, minutes: listen.minutes });

type UnitOffer = NonNullable<PlanOffer['unit']>;
/** A text on a course unit's scene with its words, once enough of them are being studied. */
export const unitReadItem = (unit: UnitOffer): PlanItem => ({ kind: 'read', title: `Read: ${unit.scene}`, detail: `A text with Unit ${unit.number}'s words`, minutes: MINUTES.unitRead, ref: unitRef(unit.id) });
/** A course unit's audio lesson. Its detail is the lesson's state, filled in as the plan is shown (it's made, then ready). */
export const unitLessonItem = (unit: UnitOffer): PlanItem => ({ kind: 'listen', title: `Listen: Unit ${unit.number} audio lesson`, detail: unit.scene, minutes: MINUTES.lesson, ref: unitRef(unit.id) });
/** Whether a unit's audio lesson is on offer: its words and grammar are in Review, and it hasn't been heard. */
export const lessonOffered = (unit: UnitOffer | undefined): unit is UnitOffer => !!unit?.open && unit.lesson;

/** A Situations scene: the course unit's own, when one is under way. */
export const sceneItem = (unit?: UnitOffer): PlanItem => (unit?.open
  ? { kind: 'speak', title: 'Speak: Situations', detail: unit.scene, minutes: MINUTES.speak, ref: unitRef(unit.id) }
  : { kind: 'speak', title: 'Speak: Situations', detail: 'A short conversation, then what to fix', minutes: MINUTES.speak });
export const justTalkItem = (): PlanItem => ({ kind: 'speak', title: 'Speak: Just talk', detail: 'A conversation about anything, then what to fix', minutes: MINUTES.speak });
export const talkItem = (talk: { title: string; detail: string }): PlanItem => ({ kind: 'speak', title: `Speak: ${talk.title}`, detail: talk.detail, minutes: MINUTES.talk, ref: TALK_REF });
export const writeItem = (): PlanItem => ({ kind: 'write', title: 'Write: a journal entry', detail: 'A few sentences, checked for you', minutes: MINUTES.write });
export const drillItem = (drill: NonNullable<PlanOffer['drill']>): PlanItem => ({ kind: 'drill', title: `Practice: ${drill.title}`, detail: drill.missed ? 'You missed some lately' : 'A few questions', minutes: MINUTES.drill, ref: drill.tool });
export const checkItem = (check: NonNullable<PlanOffer['check']>): PlanItem => ({ kind: 'drill', title: `Unit ${check.unit} check: ${PART_NAMES[check.part]}`, detail: 'The part you missed, taken again', minutes: MINUTES.drill, ref: checkRef(check.unitId, check.part) });
export const focusItem = (focus: NonNullable<PlanOffer['focus']>): PlanItem => ({ kind: 'drill', title: `Focus: ${focus.label}`, detail: "This week's focus", minutes: MINUTES.drill, ref: FOCUS_REF });
export const testItem = (test: NonNullable<PlanOffer['test']>): PlanItem => ({ kind: 'test', title: 'Weekly test', detail: `${test.questions} questions on what you studied`, minutes: test.minutes });

/** The day's thing to take in, or undefined with none on offer. The course unit gives Read and Listen their texts: one on its scene with its words, and its audio lesson. */
function takeIn(prefs: PlanPrefs, offer: PlanOffer, dayNumber: number): PlanItem | undefined {
  const { unit, read, watch, ear, listen } = offer;
  const items: Record<(typeof TAKE_IN)[number], PlanItem | undefined> = {
    read: unit?.read ? unitReadItem(unit) : read && readItem(read),
    ear: ear && earItem(ear),
    watch: watch && watchItem(watch),
    listen: lessonOffered(unit) ? unitLessonItem(unit) : listen && wordsItem(listen),
  };
  const pick = rotate(TAKE_IN.filter((k) => prefs.kinds[k] && items[k]), dayNumber);
  return pick && items[pick];
}

/** The speaking whose turn it is, the `turn`th time speaking comes up: a scene, then Just talk (an open conversation), then a new topic for the One-minute talk. */
function speakTurn(offer: PlanOffer, turn: number): PlanItem {
  const at = turn % (offer.talk ? 3 : 2);
  if (at === 2 && offer.talk) return talkItem(offer.talk);
  return at === 1 ? justTalkItem() : sceneItem(offer.unit);
}

/** The day's thing to produce, or undefined with none on offer. */
function produce(prefs: PlanPrefs, offer: PlanOffer, dayNumber: number): PlanItem | undefined {
  // The week's test is the day's thing to produce: on the day it's taken, it's enough.
  if (offer.test) return testItem(offer.test);
  // A part of a unit check that was missed comes back as the day's drill, ahead of the week's focus: the unit's level waits on it.
  if (offer.check && prefs.kinds.drill) return checkItem(offer.check);
  // A topic's second and third talk only help while the last one is fresh, so they go ahead of what can wait.
  if (offer.talk?.waiting && prefs.kinds.speak) return talkItem(offer.talk);
  // The week's focus takes the drill's place: it's what was missed most last week.
  if (offer.focus && prefs.kinds.drill) return focusItem(offer.focus);
  const open = PRODUCE.filter((k) => prefs.kinds[k] && (k === 'drill' ? offer.drill : offer[k as 'speak' | 'write']));
  // A drill with misses comes first: it's what's been going wrong. Otherwise each in turn.
  const pick = offer.drill?.missed && open.includes('drill') ? 'drill' : rotate(open, dayNumber);
  if (pick === 'drill' && offer.drill) return drillItem(offer.drill);
  if (pick === 'speak') return speakTurn(offer, Math.floor(dayNumber / open.length));
  return pick === 'write' ? writeItem() : undefined;
}

/**
 * The day's items: reviews first, then new words in the time left, then one thing to take in and one
 * to produce if there's room. Room for the thing to take in is saved before new words are counted, up to
 * half of what's left, so however many wait, both fit. `dayNumber` is the study day counted from any fixed
 * day, for the turns.
 */
export function planDay(prefs: PlanPrefs, offer: PlanOffer, dayNumber: number): PlanItem[] {
  const items: PlanItem[] = [];
  let left = prefs.minutes;
  if (offer.due > 0) {
    const minutes = Math.max(1, Math.ceil((offer.due * offer.secondsPerReview) / 60));
    items.push({ kind: 'reviews', title: 'Reviews', detail: plural(offer.due, 'card', 'cards'), minutes });
    left -= minutes;
  }
  if (offer.cram && prefs.kinds.cram) {
    // A cram has a date, so its step comes before anything that can wait. Its detail is the step
    // itself, filled in as the plan is shown (it changes as the cram goes on).
    items.push({ kind: 'cram', title: `Cram: ${offer.cram.name}`, detail: '', minutes: MINUTES.cram, ref: offer.cram.id });
    left -= MINUTES.cram;
  }
  if (left <= 0) return items;
  const input = takeIn(prefs, offer, dayNumber);
  const room = input ? Math.min(input.minutes, ROOM_TO_TAKE_IN) : 0;
  const saved = left >= ROOM_TO_TAKE_IN && room * 2 <= left ? room : 0;
  if (offer.fresh > 0) {
    const lessons = Math.min(offer.lessons ?? 0, offer.fresh);
    const seconds = (n: number) => Math.min(n, lessons) * SECONDS_PER_LESSON + Math.max(0, n - lessons) * offer.secondsPerNew;
    let fits = 0;
    while (fits < offer.fresh && seconds(fits + 1) <= (left - saved) * 60) fits++;
    if (fits > 0) {
      const minutes = Math.max(1, Math.ceil(seconds(fits) / 60));
      // The course's unit is named with how many of today's new cards are its words. On most days some are grammar, number
      // or reverse cards, so when only part of today's fits, which ones those are isn't known unless they all are.
      const unit = offer.course;
      const fromUnit = !unit?.words ? undefined
        : unit.words >= offer.fresh ? `${fits} from Unit ${unit.unit}`
          : fits === offer.fresh ? `${unit.words} of ${fits} from Unit ${unit.unit}` : undefined;
      items.push({ kind: 'new', title: 'New words', detail: fromUnit ?? (fits < offer.fresh ? `${fits} of ${offer.fresh} left today` : plural(fits, 'word', 'words')), minutes, ...(fits < offer.fresh ? { leaves: offer.fresh - fits } : {}) });
      left -= minutes;
    }
  }
  if (input && (saved || left >= ROOM_TO_TAKE_IN)) {
    items.push(input);
    left -= input.minutes;
  }
  if (left >= ROOM_TO_PRODUCE) {
    const output = produce(prefs, offer, dayNumber);
    if (output) items.push(output);
  }
  return items;
}

/** Whether the new words the plan asked for have been started, from the day's new cards left now: those it left out aren't needed for it. */
export const newWordsDone = (item: Pick<PlanItem, 'leaves'>, fresh: number): boolean => fresh <= (item.leaves ?? 0);

/** The day's plan with what's done marked, and how many minutes of it are done. One skipped and then done after all is done. */
export function withDone(items: readonly PlanItem[], done: (kind: PlanKind) => boolean): { items: PlanItem[]; doneMinutes: number } {
  const marked = items.map((item) => markDone(item, done(item.kind)));
  return { items: marked, doneMinutes: marked.reduce((sum, i) => sum + (i.done ? i.minutes : 0), 0) };
}

/** `item` done or not. Done, it's no longer skipped. */
export function markDone(item: PlanItem, done: boolean): PlanItem {
  const { skipped, ...rest } = item;
  return { ...rest, ...(skipped && !done ? { skipped } : {}), done };
}

/** The minutes planned for the day: one skipped takes none. */
export const plannedMinutes = (items: readonly PlanItem[]): number => items.reduce((sum, i) => sum + (i.skipped ? 0 : i.minutes), 0);

/** The items whose doing is recorded here, having no count of their own elsewhere. */
export type RecordedKind = 'ear' | 'listen' | 'speak' | 'write' | 'focus';

/** `state` with a lesson or an easy text heard, a scene played or an entry written at `now`. */
export function recordPlanDone(state: PlanState, kind: RecordedKind, language: Language, now: number): PlanState {
  return { ...state, done: { ...state.done, [`${kind}|${language}`]: now } };
}

/** What says whose easy text is due (`easyTextOn`): when one was last heard in each language, and whether its deck in `rows` (Read & Listen's) has the words for one. */
export function easyTextInput(maintaining: Maintaining, state: PlanState, rows: readonly { deck: string; totals?: DeckTotals }[], dayStartsAtHour: number): EasyTextInput {
  const words = new Map<Language, number>();
  for (const { deck, totals } of rows) {
    const language = totals && languageOfDeck(deck)?.language;
    if (language) words.set(language, Math.max(words.get(language) ?? 0, totals.learning.notes + totals.young.notes + totals.mature.notes));
  }
  return {
    maintaining,
    heard: (language) => {
      const at = state.done[`ear|${language}`];
      return at === undefined ? undefined : studyDayKey(new Date(at), dayStartsAtHour);
    },
    enough: (language) => (words.get(language) ?? 0) >= EASY_TEXT_WORDS,
  };
}

/** A maintained language's easy text as an item of the day's plan. */
export const easyTextItem = (text: EasyText, name: string): PlanItem => ({
  kind: 'ear', title: `Listen: ${text.title}`, detail: `An easy text in ${name}, by ear first`, minutes: text.minutes, ref: String(text.id), language: text.language, ...(text.skipped ? { skipped: true } : {}),
});

const KEPT_DAYS = 14;

/** `state` with the day's outcome, keeping the latest fortnight. */
export function recordDay(state: PlanState, day: string, outcome: 'all' | 'part' | null): PlanState {
  const days = { ...state.days };
  if (outcome) days[day] = outcome; else delete days[day];
  const kept = Object.keys(days).sort().slice(-KEPT_DAYS);
  return { ...state, days: Object.fromEntries(kept.map((d) => [d, days[d]])) };
}

/** The day's outcome from its items: all done, part, or none. One skipped isn't missing from the day. */
export function outcomeOf(items: readonly PlanItem[]): 'all' | 'part' | null {
  const n = items.filter((i) => i.done).length;
  return n === 0 ? null : items.every((i) => i.done || i.skipped) ? 'all' : 'part';
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const KINDS: readonly PlanKind[] = ['reviews', 'new', ...CHOICE_KINDS, 'test'];

/** One kept item, or none when it can't be read. */
function parseItem(i: unknown): PlanItem[] {
  if (!isRecord(i) || !KINDS.includes(i.kind as PlanKind) || typeof i.title !== 'string' || typeof i.detail !== 'string' || typeof i.minutes !== 'number') return [];
  const v = i.video;
  const video = isRecord(v) && typeof v.id === 'string' && typeof v.title === 'string' && typeof v.channel === 'string' && typeof v.list === 'string'
    ? { id: v.id, title: v.title, channel: v.channel, list: v.list }
    : undefined;
  return [{
    kind: i.kind as PlanKind, title: i.title, detail: i.detail, minutes: i.minutes,
    ...(typeof i.ref === 'string' ? { ref: i.ref } : {}),
    ...(video ? { video } : {}),
    ...(typeof i.leaves === 'number' ? { leaves: i.leaves } : {}),
    ...(typeof i.chosen === 'number' ? { chosen: i.chosen } : {}),
    ...(i.skipped === true ? { skipped: true } : {}),
  }];
}

export function parsePlanPrefs(raw: string | null): PlanPrefs {
  let saved: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (isRecord(parsed)) saved = parsed;
  } catch {
    // Not JSON: the defaults.
  }
  const kinds = { ...DEFAULT_PLAN_PREFS.kinds };
  if (isRecord(saved.kinds)) for (const k of CHOICE_KINDS) if (typeof saved.kinds[k] === 'boolean') kinds[k] = saved.kinds[k] as boolean;
  return {
    on: typeof saved.on === 'boolean' ? saved.on : DEFAULT_PLAN_PREFS.on,
    minutes: PLAN_MINUTES.find((m) => m === saved.minutes) ?? DEFAULT_PLAN_PREFS.minutes,
    language: LANGUAGE_ORDER.find((l) => l === saved.language) ?? 'auto',
    kinds,
  };
}

export function parsePlanState(raw: string | null): PlanState {
  let saved: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (isRecord(parsed)) saved = parsed;
  } catch {
    // Not JSON: nothing kept.
  }
  const days: PlanState['days'] = {};
  if (isRecord(saved.days)) for (const [d, o] of Object.entries(saved.days)) if (o === 'all' || o === 'part') days[d] = o;
  const done: PlanState['done'] = {};
  if (isRecord(saved.done)) for (const [k, t] of Object.entries(saved.done)) if (typeof t === 'number') done[k] = t;
  const s = saved.saved;
  const items = isRecord(s) && Array.isArray(s.items) ? s.items.flatMap(parseItem) : [];
  const language = isRecord(s) ? LANGUAGE_ORDER.find((l) => l === s.language) : undefined;
  const plan = isRecord(s) && typeof s.day === 'string' && typeof s.minutes === 'number' && language
    ? { day: s.day, language, minutes: s.minutes, ...(typeof s.focus === 'string' ? { focus: s.focus } : {}), ...(typeof s.cram === 'string' ? { cram: s.cram } : {}), ...(typeof s.test === 'string' ? { test: s.test } : {}), items }
    : undefined;
  const e = saved.easy;
  const easyIn = isRecord(e) ? LANGUAGE_ORDER.find((l) => l === e.language) : undefined;
  const easy = isRecord(e) && easyIn && typeof e.day === 'string' && typeof e.id === 'number' && typeof e.title === 'string' && typeof e.minutes === 'number'
    ? { day: e.day, language: easyIn, id: e.id, title: e.title, minutes: e.minutes, ...(e.skipped === true ? { skipped: true } : {}) }
    : undefined;
  return { days, done, ...(plan ? { saved: plan } : {}), ...(easy ? { easy } : {}) };
}

/** The last seven study days' outcomes, oldest first, for the week's dots: each day's key and its first letter. */
export function weekDots(state: PlanState, today: string): { day: string; letter: string; outcome: 'all' | 'part' | null }[] {
  const [y, m, d] = today.split('-').map(Number);
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(y, m - 1, d - 6 + i);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return { day: key, letter: 'SMTWTFS'[date.getDay()], outcome: state.days[key] ?? null };
  });
}

/** The study day as a number, for the day's turns: days since 1 January 2000. */
export function dayNumberOf(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2000, 0, 1)) / 86_400_000);
}
