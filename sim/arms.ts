import { Franki, type CardSort, type FrankiSetup } from './franki';
import { exam, wordsKnown, type UnitScore } from './exam';
import { FIRST_WORDS } from '../src/core/fromZero';
import { BEGINNER, Learner, seeded, type LearnerProfile } from './learner';
import { PRACTICE, Student, type PracticeSizes } from './study';
import { skillWordTraits, type SimWord } from './wordList';
import { isSettled } from '../src/core/progress';
import { SKILL_WORDS_TAG } from '../src/core/priority';
import { drillOfTags } from '../src/tools/skills';
import { COURSES } from '../src/tools/courses';

/** One way of using Franki for the same hour a day. */
export interface Arm extends FrankiSetup {
  id: string;
  /** What it is, in a line. */
  about: string;
  /** Follow Today's plan (60 minutes) instead of only Review. */
  plan: boolean;
  /** Add the next course unit's words without being asked, once every course word in the deck has been started. */
  addsUnits?: boolean;
}

const PL = { language: 'pl', languageName: 'Polish', course: true, skillCards: true } as const;

export const ARMS: readonly Arm[] = [
  { id: 'review-10', about: "Review only, at Start from zero's 10 new cards a day, adding words when Franki offers to", ...PL, plan: false },
  { id: 'review-10-adds', about: 'The same, adding the next course unit as soon as the last one is all started', ...PL, plan: false, addsUnits: true },
  { id: 'review-10-adds-fix', about: 'What if: the same, with up to 3 of the 10 going to waiting grammar and sentence cards first', ...PL, plan: false, addsUnits: true, drillsFirst: 30 },
  { id: 'review-10-no-skills', about: 'Review only at 10 new cards a day, with no skill cards', ...PL, plan: false, skillCards: false },
  { id: 'plan-10', about: "Today's plan of 60 minutes, at 10 new cards a day", ...PL, plan: true },
  { id: 'review-60', about: 'Review only, with a daily goal of 60 minutes', ...PL, plan: false, goalMinutes: 60 },
  { id: 'review-60-adds', about: 'The same, adding the next course unit as soon as the last one is all started', ...PL, plan: false, goalMinutes: 60, addsUnits: true },
  { id: 'review-60-adds-fix', about: 'What if: the same, with up to 30% of new cards going to waiting grammar and sentence cards first', ...PL, plan: false, goalMinutes: 60, addsUnits: true, drillsFirst: 30 },
  { id: 'review-60-open', about: "Review only, with a daily goal of 60 minutes and no limit on reviews (Anki's default is 200 a day, new cards included)", ...PL, plan: false, goalMinutes: 60, reviewsPerDay: 9999 },
  { id: 'review-60-open-fix', about: 'What if: the same, adding units promptly, with up to 30% of new cards going to waiting grammar and sentence cards first', ...PL, plan: false, goalMinutes: 60, reviewsPerDay: 9999, addsUnits: true, drillsFirst: 30 },
  { id: 'plan-40', about: "Today's plan of 60 minutes, with a daily goal of 40", ...PL, plan: true, goalMinutes: 40 },
  { id: 'plan-60', about: "Today's plan of 60 minutes, with a daily goal of 60", ...PL, plan: true, goalMinutes: 60 },
  { id: 'plan-60-open', about: 'The same, with no limit on reviews', ...PL, plan: true, goalMinutes: 60, reviewsPerDay: 9999 },
  { id: 'no-course', about: 'Review only, a 60 minute goal, the most common words first and no course', ...PL, course: false, plan: false, goalMinutes: 60 },
  { id: 'greek', about: 'Greek, which has no course: Review only, a 60 minute goal', language: 'el', languageName: 'Greek', course: false, skillCards: true, plan: false, goalMinutes: 60 },
];

export interface RunOptions {
  days: number;
  profile?: LearnerProfile;
  seed?: number;
  practice?: PracticeSizes;
  minutes?: number;
  /** Days between tunings of the daily goal. The app tunes every day (1); every third day gives much the same run in half the time (README). */
  tuneEvery?: number;
}

export interface DayRow {
  day: number;
  minutes: number;
  reviews: number;
  correct: number;
  asked: number;
  started: Partial<Record<CardSort, number>>;
  /** New cards the deck still offered, and due cards left, when the learner stopped. */
  freshLeft: number;
  dueLeft: number;
  /** New cards the deck counts as waiting, and whether "Add new words" was offered. */
  waiting: number;
  offered: boolean;
  newPerDay: number;
  added: number;
  /** The course unit Today shows as the one under way, counted from 1. */
  unit?: number;
  done?: string[];
}

export interface Check {
  day: number;
  /** Words in the deck started, and how many the learner would know. */
  started: number;
  known: Record<'see' | 'say' | 'hear', number>;
  courseKnown: number;
  /** Words Franki counts as settled. */
  settled: number;
  points: number;
  frames: number;
  exam?: UnitScore[];
}

export interface Unit { id: string; started?: number; allStarted?: number; settled?: number; done?: number; firstPoint?: number; lastPoint?: number; points: number }

export interface Result {
  arm: string;
  about: string;
  days: DayRow[];
  checks: Check[];
  units: Unit[];
  firstFrame?: number;
  firstLesson?: number;
  /** Released drill cards never answered at the end, and the longest a released drill waited for its first answer. */
  neverAnswered: number;
  longestWait: number;
  /** Day the course's last word was added, and the last one started. */
  courseAdded?: number;
  courseStarted?: number;
  mixups: number;
}

const START = (day: number) => new Date(2026, 0, 5 + day, 18, 0);

/** Lives `days` days of an hour of study and reports what happened. */
export function run(arm: Arm, list: ReadonlyMap<string, SimWord>, options: RunOptions): Result {
  const { days, profile = BEGINNER, seed = 1, practice = PRACTICE, minutes = 60, tuneEvery = 3 } = options;
  const learner = new Learner(profile, seeded(seed * 7919));
  const app = new Franki(arm, seeded(seed * 104729));
  const student = new Student(app, learner, practice);
  for (const w of list.values()) learner.meets(w);

  const addWords = (count: number, at: Date): number => {
    const words = app.suggested(count, list);
    for (const w of words) app.addWord(w, at);
    return words.length;
  };
  const rows: DayRow[] = [];
  const checks: Check[] = [];
  const drillSince = new Map<string, number>();
  const drillWaited = new Map<string, number>();
  const course = arm.course ? COURSES[arm.language] ?? [] : [];
  const units = course.map((u): Unit => ({ id: u.id, points: u.points.length }));
  let courseAdded: number | undefined;
  const courseWords = new Set((COURSES[arm.language] ?? []).flatMap((u) => u.words.map(([w]) => w)));
  let courseStarted: number | undefined;

  addWords(FIRST_WORDS, START(0));
  for (let day = 0; day < days; day++) {
    const start = START(day);
    if (profile.daysOff && learner.random() < profile.daysOff) continue;
    app.startDay(start);
    if (arm.goalMinutes && day % tuneEvery === 0) app.tuneGoal(start);
    const until = new Date(start.getTime() + minutes * 60_000);
    const before = app.answers.length;
    let end: Date;
    let done: string[] | undefined;
    if (arm.plan) { const p = student.planned(start, until, 60); end = p.end; done = p.done; }
    else end = app.session(start, until, Infinity, student.answer);
    // The finished session's rows: skill cards while the deck has none, and new words while it runs low.
    const left = app.row(end);
    const wanted = app.wordsWanted(left);
    let added = wanted ? addWords(wanted, end) : 0;
    if (arm.addsUnits && !added) added = addWords(nextUnit(app), end);
    if (arm.skillCards && day === 0) for (const { fields } of app.addSkillCards(end)) learner.meets(skillWordTraits(fields.Entry, fields.PartOfSpeech, fields.Meaning));

    const today = app.answers.slice(before);
    const started: DayRow['started'] = {};
    for (const a of today) if (a.wasNew) { const sort = app.sortOf(app.cards.get(a.cardId)!); started[sort] = (started[sort] ?? 0) + 1; }
    const reviews = today.filter((a) => a.kind === 'review');
    rows.push({
      day, minutes: (end.getTime() - start.getTime()) / 60_000, reviews: today.length, asked: reviews.length, correct: reviews.filter((a) => a.rating > 1).length,
      started, freshLeft: left.fresh, dueLeft: left.due, waiting: left.unstudied, offered: wanted > 0, newPerDay: app.newPerDay, added, ...(app.progress?.current === undefined ? {} : { unit: app.progress.current + 1 }), ...(done ? { done } : {}),
    });

    for (const c of app.cards.values()) {
      if (!drillOfTags(app.notes.get(c.noteId)!.tags)) continue;
      if (c.sched.reps > 0) { if (drillSince.has(c.id) && !drillWaited.has(c.id)) drillWaited.set(c.id, day - drillSince.get(c.id)!); }
      else if (c.suspended) drillSince.delete(c.id);
      else if (!drillSince.has(c.id)) drillSince.set(c.id, day);
    }
    const progress = app.progress;
    if (progress) progress.units.forEach((u, i) => {
      const unit = units[i];
      if (u.started) unit.started ??= day;
      if (u.started === u.words.length) unit.allStarted ??= day;
      if (u.done) unit.done ??= day;
      if (u.settled >= 0.9 * u.words.length) unit.settled ??= day;
      const live = [...u.points, ...u.frames].filter((p) => p.state === 'learning' || p.state === 'settled').length;
      if (live) unit.firstPoint ??= day;
      if (live === u.points.length + u.frames.length) unit.lastPoint ??= day;
    });
    if (course.length) {
      if ([...courseWords].every((w) => app.added.has(w))) courseAdded ??= day;
      if ([...courseWords].every((w) => learner.hasStudied(w))) courseStarted ??= day;
    }

    if ([30, 60, 90, 120, 180].includes(day + 1) || day === days - 1) {
      const at = new Date(end.getTime() + 12 * 3600_000);
      const live = (group: string) => [...app.cards.values()].filter((c) => c.sched.reps > 0 && drillOfTags(app.notes.get(c.noteId)!.tags)?.step.group === group).length;
      checks.push({
        day: day + 1, started: student.started.length, known: wordsKnown(learner, student.started, at), courseKnown: wordsKnown(learner, courseWords, at).see,
        settled: [...app.wordOf.keys()].filter((id) => app.cardsOfNote(id).some(isSettled)).length, points: live('grammar'), frames: live('frames'),
        ...(arm.language === 'pl' ? { exam: exam(learner, at) } : {}),
      });
    }
  }
  const lastDay = rows.length ? rows[rows.length - 1].day : 0;
  const open = [...drillSince.entries()].filter(([id]) => !drillWaited.has(id) && !app.cards.get(id)!.suspended);
  return {
    arm: arm.id, about: arm.about, days: rows, checks,
    units,
    firstFrame: student.firstFrame && dayOf(student.firstFrame), firstLesson: student.firstLesson && dayOf(student.firstLesson),
    neverAnswered: open.length, longestWait: Math.max(0, ...drillWaited.values(), ...open.map(([, since]) => lastDay - since)),
    courseAdded, courseStarted, mixups: learner.mixups,
  };
}

/** How many words of the next course unit to add: none until every word added from the units so far has been started. The skill cards' own words (numbers, days) don't count: they came on their own. */
function nextUnit(app: Franki): number {
  const units = app.progress?.units ?? [];
  const next = units.findIndex((u) => u.inDeck < u.words.length);
  if (next < 0) return 0;
  const waits = units.slice(0, next + 1).some((u) => u.words.some((w) => !w.started && w.noteIds.some((id) => !app.notes.get(id)!.tags.includes(SKILL_WORDS_TAG))));
  return waits ? 0 : units[next].words.length - units[next].inDeck;
}

const dayOf = (d: Date) => Math.round((d.getTime() - START(0).getTime()) / 86_400_000);
