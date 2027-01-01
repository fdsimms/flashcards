import { questionKey, type DrillQuestion } from './skills';
import { contrastSet } from './contrasts';
import { frameById } from './frames';
import { askEarAgain, isEarTrainingQuestion } from './earTraining/questions';
import { askPairAgain, heardOf, type SoundQuestion } from './hearingCards';
import { isPictureQuestion } from './pictureCard/deal';
import { isTalkQuestion } from './unitTalk';
import type { PracticeRecord, Verdict } from '../core/forms';

/**
 * A skill card's questions for one study day, kept so they don't change under the learner: the same
 * card shown again (after an undo, or later that day) has the same ones, and tomorrow's are new.
 * `round` is the day's full set, drawn the first time the card comes up. `right` is what has been had
 * right since: it isn't asked again that day, whatever the card was rated. Once everything has been,
 * Good takes the card off its steps (`drillCleared`), and one that comes back all the same (rated Again or
 * Hard) gets a new round. `marks` are the ones marked since the card was last rated, so a card left
 * before its rating comes back with the same round and results. Per card, one record: a record from an earlier day, or for another step,
 * counts as none. Practice only; nothing here reaches a rating (tests/tools/noGrading.test.ts).
 */
export interface CardRound {
  /** The study day (`studyDayKey`), the step the questions are from, and the questions. */
  day: string;
  stepId: string;
  round: DrillQuestion[];
  /** The `questionKey`s of the ones had right. */
  right: string[];
  /** The questions marked since the card was last rated, oldest first, and the `questionKey`s of the ones skipped in that time. */
  marks?: DrillMark[];
  skipped?: string[];
  /** A Which word fits card's meanings were sorted since it was last rated (contrastSort.ts), so they aren't dealt again when it comes back. */
  sorted?: true;
}

/** One marked question, with what the card's results show of it and what the suggested rating is worked out from. */
export interface DrillMark {
  question: DrillQuestion;
  right: boolean;
  verdict: Verdict;
  /** How long the answer took to give, and whether it was said aloud. */
  ms: number;
  spoken: boolean;
  typed?: { given: string; verdict: Verdict; counted?: boolean; record?: PracticeRecord };
  picked?: number;
  given?: readonly string[];
}

/** Every card's record, by card id. */
export type CardRounds = Record<string, CardRound>;

/** The record for `cardId` if it's from `day` and `stepId`; otherwise none. */
export function roundOf(rounds: CardRounds, cardId: string, day: string, stepId: string): CardRound | undefined {
  const found = rounds[cardId];
  return found && found.day === day && found.stepId === stepId ? found : undefined;
}

/** A question asked again after it was missed: one that is only heard is drawn afresh in its place, or the answer given earlier would be remembered, not heard. */
const askedAgain = (q: DrillQuestion): DrillQuestion => (q.kind === 'sound' ? { kind: 'sound', ...askPairAgain(q) } : q.kind === 'ear' ? { kind: 'ear', ...askEarAgain(q) } : q);

/** What the card still asks: the day's round without what was had right. */
export const questionsToAsk = (record: CardRound): DrillQuestion[] => record.round.filter((q) => !record.right.includes(questionKey(q))).map(askedAgain);

/**
 * Whether nothing of the card's round is left to ask. `asking` is the one question of a card with no marks, on screen and
 * not yet rated: Good is what counts it as had (`singleHadRight`), so it's left out. A card with no round hasn't any.
 */
export const drillCleared = (record: CardRound | undefined, asking?: string): boolean =>
  !!record && record.round.every((q) => { const key = questionKey(q); return key === asking || record.right.includes(key); });

/** `rounds` with the card's questions and right answers put back as they were, and whether its meanings had been sorted (an undo, after a new round replaced them). */
export function withRestored(rounds: CardRounds, cardId: string, round: DrillQuestion[], right: string[], sorted: boolean): CardRounds {
  const record = rounds[cardId];
  return record ? { ...rounds, [cardId]: { day: record.day, stepId: record.stepId, round, right, ...(sorted ? { sorted } : {}) } } : rounds;
}

/** `rounds` with whether the card's meanings have been sorted since it was last rated. Unchanged when the card has no record. */
export function withSorted(rounds: CardRounds, cardId: string, sorted: boolean): CardRounds {
  const record = rounds[cardId];
  if (!record || !!record.sorted === sorted) return rounds;
  const { sorted: _sorted, ...rest } = record;
  return { ...rounds, [cardId]: sorted ? { ...rest, sorted } : rest };
}

/**
 * Where a showing of the card starts: what was marked and not yet rated, what is still to ask, and what had been had right
 * before those marks (what an undo of the card's rating puts back).
 */
export function resumeOf(record: CardRound): { marks: DrillMark[]; unasked: DrillQuestion[]; before: string[] } {
  const marks = record.marks ?? [];
  const done = new Set([...marks.map((m) => questionKey(m.question)), ...(record.skipped ?? [])]);
  const markedRight = new Set(marks.filter((m) => m.right).map((m) => questionKey(m.question)));
  return { marks, unasked: questionsToAsk(record).filter((q) => !done.has(questionKey(q))), before: record.right.filter((k) => !markedRight.has(k)) };
}

/** `rounds` with the card's unrated marks and skips set; none clears them. Unchanged when the card has no record. */
export function withMarks(rounds: CardRounds, cardId: string, marks: DrillMark[], skipped: string[]): CardRounds {
  const record = rounds[cardId];
  if (!record || (!marks.length && !skipped.length && !record.marks && !record.skipped)) return rounds;
  const { marks: _marks, skipped: _skipped, ...rest } = record;
  return { ...rounds, [cardId]: { ...rest, ...(marks.length ? { marks } : {}), ...(skipped.length ? { skipped } : {}) } };
}

/** `rounds` with a new round for the card (nothing of it right yet), and every record from an earlier day dropped. */
export function withRound(rounds: CardRounds, cardId: string, day: string, stepId: string, round: DrillQuestion[]): CardRounds {
  const today = Object.fromEntries(Object.entries(rounds).filter(([, r]) => r.day === day));
  return { ...today, [cardId]: { day, stepId, round, right: [] } };
}

/** `rounds` with the card's right answers set. Unchanged when the card has no record. */
export function withRight(rounds: CardRounds, cardId: string, right: string[]): CardRounds {
  const record = rounds[cardId];
  return record ? { ...rounds, [cardId]: { ...record, right } } : rounds;
}

/** `rounds` with one question of the card's round, by its key, replaced by another. Unchanged when the round doesn't have it. */
export function withSwapped(rounds: CardRounds, cardId: string, key: string, to: DrillQuestion): CardRounds {
  const record = rounds[cardId];
  const at = record ? record.round.findIndex((q) => questionKey(q) === key) : -1;
  return at < 0 ? rounds : { ...rounds, [cardId]: { ...record, round: record.round.map((q, i) => (i === at ? to : q)) } };
}

/** `right` with `key` in it, or out of it. */
export const marked = (right: readonly string[], key: string, isRight: boolean): string[] => [...right.filter((k) => k !== key), ...(isRight ? [key] : [])];

/**
 * Whether a showing with no Missed it / Got it was had right: a typed answer that was right (or
 * marked correct), else by the rating. Again and Hard keep the question, except a months or weekdays
 * card with no name tapped as missed, where Hard is still every name had.
 */
export const singleHadRight = (rating: number, typedRight: boolean, allNamed: boolean): boolean => typedRight || rating > (allNamed ? 1 : 2);

/** A set kept whole in a stored question (aspectExamples.ts): its words and its sentence, in the shape `showSentence` reads. */
const isOwnSet = (v: unknown, index: number): boolean => isObject(v) && typeof v.id === 'string' && Array.isArray(v.words) && v.words.length >= 2
  && v.words.every((w) => isObject(w) && typeof w.word === 'string' && typeof w.rule === 'string')
  && Array.isArray(v.sentences) && isObject(v.sentences[index]) && Array.isArray(v.sentences[index].tokens) && isNumber(v.sentences[index].answer) && !!v.words[v.sentences[index].answer as number];

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Whether `v` is a question this version can show: a stored one from an older shape is dropped, not drawn wrongly. */
export function isDrillQuestion(v: unknown): v is DrillQuestion {
  if (!isObject(v)) return false;
  switch (v.kind) {
    case 'time': return isObject(v.time) && isNumber(v.time.hour) && isNumber(v.time.minute) && (v.use === undefined || v.use === 'is' || v.use === 'at');
    case 'number': return isObject(v.question) && (isNumber(v.question.n) || typeof v.question.written === 'string');
    case 'date': return isObject(v.date) && isNumber(v.date.year) && isNumber(v.date.month) && isNumber(v.date.day) && isObject(v.parts);
    case 'money': return isNumber(v.amount);
    case 'heard': return isNumber(v.n);
    case 'order': return v.list === 'months' || v.list === 'weekdays';
    case 'count': return isObject(v.question) && isNumber(v.question.noun) && isNumber(v.question.n);
    // A sentence of a set this version still has: one edited out since is dropped.
    // A sentence of the learner's own carries its set, kept whole in the round.
    case 'contrast': return typeof v.setId === 'string' && isNumber(v.index) && (v.set === undefined ? !!contrastSet(v.setId)?.set.sentences[v.index] : isOwnSet(v.set, v.index));
    // A word of the learner's, kept whole in the round: a frame this version still has.
    case 'frame': return typeof v.frame === 'string' && !!frameById(v.frame) && isObject(v.filler) && typeof v.filler.id === 'string' && typeof v.filler.text === 'string' && typeof v.filler.meaning === 'string' && Array.isArray(v.filler.categories);
    // A verb form of the learner's, kept whole in the round.
    case 'tense': return ['noteId', 'entry', 'meaning', 'key', 'tense', 'person'].every((k) => typeof v[k] === 'string')
      && Array.isArray(v.answers) && v.answers.length > 0 && v.answers.every((a) => typeof a === 'string')
      && Array.isArray(v.otherForms) && typeof v.irregular === 'boolean'
      && (v.prompt === undefined || typeof v.prompt === 'string') && (v.takes === undefined || typeof v.takes === 'string');
    // A sentence of a takes card, kept whole in the round.
    case 'takes': return ['entry', 'takes', 'english', 'html'].every((k) => typeof v[k] === 'string');
    case 'spell': return ['entry', 'meaning', 'roman'].every((k) => typeof v[k] === 'string');
    // A pair this version still has, with the word that was played.
    case 'sound': return ['language', 'sound', 'pair', 'word'].every((k) => typeof v[k] === 'string') && (v.nth === undefined || isNumber(v.nth)) && !!heardOf(v as unknown as SoundQuestion);
    // A conversation or a line to answer, kept whole in the round.
    case 'listening':
    case 'replying': return isTalkQuestion(v);
    // A picture whose drawings this version still has, with every word in it.
    case 'picture': return isPictureQuestion(v);
    // A question of a step this version still has.
    case 'ear': return isEarTrainingQuestion(v);
    default: return false;
  }
}

const isMark = (v: unknown): v is DrillMark => isObject(v) && isDrillQuestion(v.question) && typeof v.right === 'boolean' && typeof v.verdict === 'string' && isNumber(v.ms) && typeof v.spoken === 'boolean';

/** What was saved, read back leniently: a record that isn't whole is dropped. */
export function parseRounds(raw: unknown): CardRounds {
  if (!isObject(raw)) return {};
  const out: CardRounds = {};
  for (const [cardId, r] of Object.entries(raw)) {
    if (!isObject(r) || typeof r.day !== 'string' || typeof r.stepId !== 'string' || !Array.isArray(r.round) || !Array.isArray(r.right)) continue;
    if (!r.round.length || !r.round.every(isDrillQuestion)) continue;
    out[cardId] = { day: r.day, stepId: r.stepId, round: r.round, right: r.right.filter((k): k is string => typeof k === 'string') };
    // Marks that aren't whole are dropped together: results with a question missing would read as a better round.
    if (Array.isArray(r.marks) && r.marks.every(isMark)) out[cardId].marks = r.marks;
    if (Array.isArray(r.skipped)) out[cardId].skipped = r.skipped.filter((k): k is string => typeof k === 'string');
    if (r.sorted === true) out[cardId].sorted = true;
  }
  return out;
}

/** What was read from the file with the rounds made since: those win, as they are what the learner was shown. */
export const mergeRounds = (stored: CardRounds, fresh: CardRounds): CardRounds => ({ ...stored, ...fresh });
