/**
 * The rest of a preset's Anki options, beyond daily limits, steps and retention (presetOptions.ts):
 * burying, leeches, easy days, audio and the answer timer, Auto Advance, and display order. Franki
 * already schedules by every one of them (`readDeckConfig`, src/anki/collection.ts); Anki options
 * (DeckPreset.tsx) lists them as groups, each its own page, and src/anki/presetWrites.ts writes them as
 * Anki does. Numbers for the choices are Anki's enums (proto/anki/deck_config.proto). A group's own
 * page is DeckPresetGroup.tsx; "This deck only" is the deck's own limits (Deck.Normal).
 */

import { formatSteps, LIMIT_MAX, parseRetention, wholeNumber, type PresetOptions } from './presetOptions';

export interface PresetMore {
  buryNew: boolean;
  buryReviews: boolean;
  buryInterdayLearning: boolean;
  /** Lapses before a card is a leech. */
  leechThreshold: number;
  /** 0 suspends a leech, 1 only tags it (LeechAction). */
  leechAction: number;
  /** Monday to Sunday: 1 normal, 0.5 reduced, 0 minimum (`easy_days_percentages`). */
  easyDays: number[];
  /** Sounds play on their own when a side shows (`disable_autoplay`, inverted). */
  autoplay: boolean;
  /** Replaying the answer plays the question's sounds first (`skip_question_when_replaying_answer`, inverted). */
  replayQuestion: boolean;
  maxAnswerSecs: number;
  showTimer: boolean;
  stopTimerOnAnswer: boolean;
  questionSecs: number;
  answerSecs: number;
  /** QuestionAction: 0 show answer, 1 reminder. */
  questionAction: number;
  /** AnswerAction: 0 bury, 1 Again, 2 Good, 3 Hard, 4 reminder. */
  answerAction: number;
  waitForAudio: boolean;
  /** NewCardGatherPriority, NewCardSortOrder, ReviewMix (new and interday), ReviewCardOrder. */
  newGatherPriority: number;
  newSortOrder: number;
  newMix: number;
  interdayLearningMix: number;
  reviewOrder: number;
}

export type PresetGroup = 'limits' | 'thisDeck' | 'steps' | 'scheduling' | 'burying' | 'leeches' | 'easyDays' | 'audio' | 'autoAdvance' | 'order';

/** The groups in Anki's own order, with what each page is called, and how a sentence names it (Undo's "Saved the burying options."). */
export const PRESET_GROUPS: { id: PresetGroup; title: string; named: string }[] = [
  { id: 'limits', title: 'Daily limits', named: 'daily limits' },
  { id: 'thisDeck', title: 'This deck only', named: "this deck's own settings" },
  { id: 'steps', title: 'Steps', named: 'steps' },
  { id: 'scheduling', title: 'Scheduling', named: 'scheduling options' },
  { id: 'burying', title: 'Burying', named: 'burying options' },
  { id: 'leeches', title: 'Leeches', named: 'leech options' },
  { id: 'easyDays', title: 'Easy days', named: 'easy days' },
  { id: 'audio', title: 'Audio and timer', named: 'audio and timer options' },
  { id: 'autoAdvance', title: 'Auto advance', named: 'Auto advance options' },
  { id: 'order', title: 'Display order', named: 'display order' },
];

/** A choice's number and its label, in the order Anki's deck options list them. */
export type Choices = { value: number; label: string }[];

export const LEECH_ACTIONS: Choices = [{ value: 0, label: 'Suspend card' }, { value: 1, label: 'Tag only' }];
/** Auto Advance's actions (QuestionAction, AnswerAction); Review's own are src/core/autoAdvance.ts. */
export const AUTO_QUESTION_ACTIONS: Choices = [{ value: 0, label: 'Show answer' }, { value: 1, label: 'Show reminder' }];
export const AUTO_ANSWER_ACTIONS: Choices = [
  { value: 0, label: 'Bury card' }, { value: 1, label: 'Answer Again' }, { value: 3, label: 'Answer Hard' },
  { value: 2, label: 'Answer Good' }, { value: 4, label: 'Show reminder' },
];
export const GATHER_ORDERS: Choices = [
  { value: 0, label: 'Deck' }, { value: 5, label: 'Deck, then random notes' }, { value: 1, label: 'Ascending position' },
  { value: 2, label: 'Descending position' }, { value: 3, label: 'Random notes' }, { value: 4, label: 'Random cards' },
];
export const SORT_ORDERS: Choices = [
  { value: 0, label: 'Card type, then order gathered' }, { value: 1, label: 'Order gathered' },
  { value: 2, label: 'Card type, then random' }, { value: 3, label: 'Random note, then card type' }, { value: 4, label: 'Random' },
];
export const MIXES: Choices = [{ value: 0, label: 'Mix with reviews' }, { value: 1, label: 'Show after reviews' }, { value: 2, label: 'Show before reviews' }];
export const REVIEW_ORDERS: Choices = [
  { value: 0, label: 'Due date, then random' }, { value: 1, label: 'Due date, then deck' }, { value: 2, label: 'Deck, then due date' },
  { value: 3, label: 'Ascending intervals' }, { value: 4, label: 'Descending intervals' }, { value: 5, label: 'Ascending ease' },
  { value: 6, label: 'Descending ease' }, { value: 7, label: 'Ascending retrievability' }, { value: 11, label: 'Descending retrievability' },
  { value: 12, label: 'Relative overdueness' }, { value: 8, label: 'Random' }, { value: 9, label: 'Order added' }, { value: 10, label: 'Reverse order added' },
];
/** An easy day's three settings, as Anki's deck options offer them. */
export const EASY_DAY_LEVELS: Choices = [{ value: 1, label: 'Normal' }, { value: 0.5, label: 'Reduced' }, { value: 0, label: 'Minimum' }];
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const choiceLabel = (choices: Choices, value: number) => choices.find((c) => c.value === value)?.label ?? choices[0].label;

/** Anki's easy days as stored, seven values: missing or short reads as normal every day. */
export function easyDaysOf(stored: number[] | undefined): number[] {
  return WEEKDAYS.map((_, i) => {
    const v = stored?.[i];
    return v === undefined ? 1 : v >= 0.75 ? 1 : v >= 0.25 ? 0.5 : 0;
  });
}

/** What the deck opened keeps for itself (Anki's "This deck" and "Today only"); today-only limits only while they're for today. */
export interface DeckOwn {
  newLimit?: number;
  reviewLimit?: number;
  desiredRetention?: number;
  newToday?: number;
  reviewToday?: number;
}

/** What "This deck only" changes: each key named is set, or with null taken off so the preset's applies again. Left out, a value is kept. */
export interface DeckOwnChange {
  newLimit?: number | null;
  reviewLimit?: number | null;
  /** The deck's own desired retention, which reaches its cards as the preset's does (`applyRetentionChange`'s `deckId`). */
  desiredRetention?: number | null;
  /** Today-only limits, for Anki's day today. */
  newToday?: number | null;
  reviewToday?: number | null;
}

/** Everything a group's line in Anki options' list is worked out from. */
export interface PresetSummaryInput { options: PresetOptions; more: PresetMore; own: DeckOwn }

const count = (n: number) => n.toLocaleString('en-US');
const joined = (parts: (string | false | undefined)[], none: string) => {
  const kept = parts.filter((p): p is string => !!p);
  return kept.length ? kept.join(', ') : none;
};

/** The line under a group's row in Anki options' list. */
export function groupSummary(group: PresetGroup, { options: o, more: m, own }: PresetSummaryInput): string {
  switch (group) {
    case 'limits': return `${count(o.newPerDay)} new, ${count(o.reviewsPerDay)} reviews`;
    case 'thisDeck': return joined([
      own.newLimit !== undefined && `${count(own.newLimit)} new`,
      own.reviewLimit !== undefined && `${count(own.reviewLimit)} reviews`,
      own.newToday !== undefined && `${count(own.newToday)} new today`,
      own.reviewToday !== undefined && `${count(own.reviewToday)} reviews today`,
      own.desiredRetention !== undefined && `${own.desiredRetention.toFixed(2)} retention`,
    ], 'None');
    case 'steps': return `${o.learnSteps.length ? `Learning steps: ${formatSteps(o.learnSteps)}` : 'No learning steps'}\n${o.relearnSteps.length ? `Relearning steps: ${formatSteps(o.relearnSteps)}` : 'No relearning steps'}`;
    case 'scheduling': return `${o.desiredRetention.toFixed(2)} retention, up to ${count(o.maxInterval)} days`;
    case 'burying': return joined([m.buryNew && 'New siblings', m.buryReviews && 'Review siblings', m.buryInterdayLearning && 'Interday learning'], 'None');
    case 'leeches': return `${m.leechThreshold} lapses, ${m.leechAction === 1 ? 'tag only' : 'suspend'}`;
    case 'easyDays': return joined(m.easyDays.map((v, i) => v < 1 && `${WEEKDAYS[i].slice(0, 3)} ${v === 0 ? 'minimum' : 'reduced'}`), 'Every day normal');
    case 'audio': return `${m.autoplay ? 'Plays on its own' : 'Plays when tapped'}${m.showTimer ? ', timer shown' : ''}`;
    case 'autoAdvance': return m.questionSecs > 0 || m.answerSecs > 0 ? `${m.questionSecs}s question, ${m.answerSecs}s answer` : 'No times set';
    case 'order': return `${choiceLabel(GATHER_ORDERS, m.newGatherPriority)}, ${choiceLabel(REVIEW_ORDERS, m.reviewOrder).toLowerCase()}`;
  }
}

/** Anki's bounds for the answer timer's cap (deck options' "Maximum answer seconds"). */
export const MAX_ANSWER_SECS = { min: 30, max: 7200 };

/** Seconds typed for Auto Advance (a decimal, as Anki allows), from 0 (off) to an hour, or why it can't be used. */
export function secondsIn(text: string): number | string {
  const t = text.trim();
  const n = Number(t);
  if (t === '' || !Number.isFinite(n) || n < 0 || n > 3600) return 'Enter a number of seconds from 0 to 3600.';
  return Math.round(n * 10) / 10;
}

/** The other options typed rather than chosen, as text. */
export type MoreTexts = Record<'leechThreshold' | 'maxAnswerSecs' | 'questionSecs' | 'answerSecs', string>;

export const moreTexts = (m: PresetMore): MoreTexts => ({
  leechThreshold: String(m.leechThreshold), maxAnswerSecs: String(m.maxAnswerSecs), questionSecs: String(m.questionSecs), answerSecs: String(m.answerSecs),
});

/** `m` with the typed options read from `texts`, or what's wrong with each that can't be used. */
export function parseMoreTexts(m: PresetMore, texts: MoreTexts): { more: PresetMore } | { errors: Partial<MoreTexts> } {
  const read = {
    leechThreshold: wholeNumber(texts.leechThreshold, 1, LIMIT_MAX),
    maxAnswerSecs: wholeNumber(texts.maxAnswerSecs, MAX_ANSWER_SECS.min, MAX_ANSWER_SECS.max),
    questionSecs: secondsIn(texts.questionSecs),
    answerSecs: secondsIn(texts.answerSecs),
  };
  const errors: Partial<MoreTexts> = {};
  for (const [k, v] of Object.entries(read)) if (typeof v === 'string') errors[k as keyof MoreTexts] = v;
  if (Object.keys(errors).length) return { errors };
  return { more: { ...m, ...(read as Record<keyof MoreTexts, number>) } };
}

/** The fields of `next` that differ from `was`, to write. */
export function moreChanges(was: PresetMore, next: PresetMore): Partial<PresetMore> {
  const out: Partial<PresetMore> = {};
  for (const k of Object.keys(next) as (keyof PresetMore)[]) {
    const a = was[k];
    const b = next[k];
    const same = Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-4) : typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-4 : a === b;
    if (!same) (out as Record<string, unknown>)[k] = b;
  }
  return out;
}

/** "This deck only" as typed: empty means none of the deck's own. */
export type OwnForm = Record<keyof DeckOwnChange, string>;

export const ownForm = (own: DeckOwn): OwnForm => ({
  newLimit: own.newLimit === undefined ? '' : String(own.newLimit),
  reviewLimit: own.reviewLimit === undefined ? '' : String(own.reviewLimit),
  desiredRetention: own.desiredRetention === undefined ? '' : own.desiredRetention.toFixed(2),
  newToday: own.newToday === undefined ? '' : String(own.newToday),
  reviewToday: own.reviewToday === undefined ? '' : String(own.reviewToday),
});

/** What "This deck only" changes from `own`, an empty field taking the deck's own value off, or what's wrong with each field. */
export function parseOwnForm(own: DeckOwn, form: OwnForm): { change: DeckOwnChange } | { errors: Partial<OwnForm> } {
  const change: DeckOwnChange = {};
  const errors: Partial<OwnForm> = {};
  const shown = ownForm(own);
  for (const k of Object.keys(form) as (keyof OwnForm)[]) {
    // A field left as shown is no change, even where it shows a value rounded (a retention of 0.8512).
    if (form[k] === shown[k]) continue;
    const t = form[k].trim();
    const v = t === '' ? null : k === 'desiredRetention' ? parseRetention(t) : wholeNumber(t, 0, LIMIT_MAX);
    if (typeof v === 'string') { errors[k] = v; continue; }
    const was = own[k] ?? null;
    const same = v === null || was === null ? v === was : Math.abs(v - was) < 1e-4;
    if (!same) change[k] = v;
  }
  return Object.keys(errors).length ? { errors } : { change };
}
