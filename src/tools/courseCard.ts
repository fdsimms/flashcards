import { grammarPoint } from '../core/grammar';
import { USES_SERVER } from '../core/serverCopy';
import type { AudioLesson } from '../reader/api';
import type { Language } from '../reader/api';
import { unitMet, type CourseCardState, type CourseProgress, type CourseUnit, type UnitProgress } from './courses';
import { ENGLISH_SLOT, FRAMES } from './frames';
import { HEARING } from './hearing';
import { SCRIPT_MODE_LABELS } from './script';
import { toolById } from './tools';
import { checkRecord, checkRow, checkToTake, UNIT_LOCKED, unitPassed, type CheckRow, type UnitCheckRecord } from './unitCheck';

/** One row of Today's course card (src/ui/CourseCard.tsx), as it reads. */
export interface CourseRow {
  id: string;
  kind: 'words' | 'point' | 'frame' | 'lesson' | 'scene' | 'check';
  title: string;
  detail: string;
  /** Done: the words all settled, or the card settled. */
  done: boolean;
  /** How far along the leading circle shows it: nothing reviewed yet, some of it, or all (`done`). */
  fill: RowFill;
  /** Its card is waiting for its turn in Review, so there is nothing to open or start yet. */
  locked: boolean;
  /** Not in the deck, or not coming up: the words to add, or a card its Skill cards switch would write or start again. */
  missing: boolean;
  /** Something is being made for it, so the row shows a spinner where its tap would be. */
  busy?: boolean;
  /** A second fact, on its own line under `detail`: what the leading circle is waiting on. */
  note?: string;
}

/** How full a row's leading circle is drawn. */
export type RowFill = 'empty' | 'partial' | 'full';

/** A card's state as the circle shows it: a card being learned is partway, a settled one is full. */
const CARD_FILL: Record<CourseCardState, RowFill> = { none: 'empty', stopped: 'empty', waiting: 'empty', new: 'empty', learning: 'partial', settled: 'full' };

/** What a grammar point's or a frame's card is doing, as the row says it. */
const CARD_DETAIL: Record<CourseCardState, string> = {
  none: 'Not in your deck. Add it in Skill cards.',
  stopped: 'Stopped. Start it again in Skill cards.',
  waiting: 'Starts in Review once its turn comes',
  new: 'New in Review',
  learning: 'Learning in Review',
  settled: 'Settled',
};

/**
 * The rows of a unit, in the card's order: its words, its grammar points, its frames, then its scene for Situations.
 * The words row says how many are studied, and a second line how many to add when the deck lacks some.
 */
export function courseRows(u: UnitProgress): CourseRow[] {
  const missing = u.words.length - u.inDeck;
  const words: CourseRow = {
    id: 'words', kind: 'words', title: 'Words',
    detail: `${u.started} of ${u.words.length} studied`,
    // The circle fills when the words are learned (a review a week or more out), which comes later than studying them.
    note: `${u.settled} of ${u.words.length} learned`,
    done: u.settled === u.words.length,
    fill: u.settled === u.words.length ? 'full' : u.started > 0 ? 'partial' : 'empty',
    locked: false,
    missing: missing > 0,
  };
  const points = u.points.map((p): CourseRow => ({
    id: p.point, kind: 'point', title: `Grammar: ${grammarPoint(p.point)?.name ?? p.point}`,
    detail: CARD_DETAIL[p.state], done: p.state === 'settled', fill: CARD_FILL[p.state], locked: p.state === 'waiting', missing: p.state === 'none' || p.state === 'stopped',
  }));
  const frames = u.frames.map((f): CourseRow => ({
    id: f.frame, kind: 'frame', title: `Sentence: ${FRAMES.find((x) => x.id === f.frame)?.english.replace(ENGLISH_SLOT, '___') ?? f.frame}`,
    detail: CARD_DETAIL[f.state], done: f.state === 'settled', fill: CARD_FILL[f.state], locked: f.state === 'waiting', missing: f.state === 'none' || f.state === 'stopped',
  }));
  // Like the unit check, the scene waits until the unit's words and grammar are in Review.
  const open = unitMet(u);
  const scene: CourseRow = { id: 'scene', kind: 'scene', title: 'Situations', detail: u.unit.scene, ...(open ? {} : { note: UNIT_LOCKED }), done: false, fill: 'empty', locked: !open, missing: false };
  return [words, ...points, ...frames, scene];
}

/** A lesson's words: at most what an audio lesson teaches. */
export const LESSON_PHRASES = 15;

/** The unit's audio lesson: the newest one made for its scene, if any. */
export const unitLesson = <L extends Pick<AudioLesson, 'scene'>>(u: UnitProgress, lessons: readonly L[]): L | undefined => lessons.find((l) => l.scene === u.unit.scene);

/**
 * The first unit whose audio lesson is open (`unitMet`) and not heard, for Today: the course moves on as a unit's lesson
 * opens, so asking only about the unit under way offered four or five units' lessons out of 24 (seen in `npm run sim`).
 * One already done is left out, so a deck that skipped ahead isn't sent back to Unit 1's; its lesson is still on its own
 * card. Undefined while the lessons aren't read, or without Read & Listen (null).
 */
export function lessonToHear(p: CourseProgress, lessons: readonly Pick<AudioLesson, 'scene' | 'heard'>[] | null | undefined): number | undefined {
  const i = lessons ? p.units.findIndex((u) => !u.done && unitMet(u) && !unitLesson(u, lessons)?.heard) : -1;
  return i < 0 ? undefined : i;
}

/** The unit Today's plan takes its Listen, Read and Speak from: the one with a lesson to hear (`lessonToHear`), else the one under way. */
export function planUnit(p: CourseProgress, lessons: readonly Pick<AudioLesson, 'scene' | 'heard'>[] | null | undefined): UnitProgress | undefined {
  const i = lessonToHear(p, lessons) ?? p.current;
  return i === undefined ? undefined : p.units[i];
}

/** The words an audio lesson for the unit is made from: its words being studied, then the rest it has in the deck, at most `LESSON_PHRASES`. */
export function lessonPhrases(u: UnitProgress): { text: string; english: string }[] {
  const inDeck = u.words.filter((w) => w.noteIds.length);
  return [...inDeck.filter((w) => w.started), ...inDeck.filter((w) => !w.started)].slice(0, LESSON_PHRASES).map((w) => ({ text: w.word, english: w.meaning }));
}

/**
 * The audio lesson row, which goes before the scene: made from the unit's words on its scene, then ready, then done
 * once played to its end. It waits, like the unit check, until the unit's words and grammar are in Review, unless a lesson
 * is already made for it. `lessons` is undefined while they're being read, null without Read & Listen; `asking` is true
 * while the request for a new one is on its way, before the server lists it as being made.
 */
export function lessonRow(u: UnitProgress, lessons: readonly AudioLesson[] | null | undefined, asking = false): CourseRow {
  const row = { id: 'lesson', kind: 'lesson' as const, title: 'Audio lesson', missing: false, locked: false };
  if (!unitMet(u) && !(lessons && unitLesson(u, lessons)?.state === 'ready')) return { ...row, locked: true, detail: UNIT_LOCKED, done: false, fill: 'empty' };
  if (lessons === null) return { ...row, detail: USES_SERVER, done: false, fill: 'empty' as const };
  const lesson = lessons && unitLesson(u, lessons);
  if (asking || lesson?.state === 'making') return { ...row, detail: 'Making your lesson. This can take a few minutes.', done: false, fill: 'empty', busy: true };
  if (!lesson) return { ...row, detail: lessons ? "Tap to make a lesson from this unit's words" : 'Looking for it', done: false, fill: 'empty' };
  if (lesson.state === 'failed') return { ...row, detail: "Couldn't be made. Tap to try again.", done: false, fill: 'empty' };
  return { ...row, detail: lesson.heard ? 'Done' : 'Ready. Tap to listen.', done: !!lesson.heard, fill: lesson.heard ? 'full' : 'empty' };
}

/** The unit check row, last on the card (unitCheck.ts's `checkRow`). */
export const checkCourseRow = (r: CheckRow): CourseRow => ({ id: 'check', kind: 'check', title: 'Unit check', detail: r.detail, done: r.done, fill: r.done ? 'full' : 'empty', locked: false, missing: false });

/** How many of a unit's words the deck doesn't have yet, for the words row's second line. */
export const wordsToAdd = (u: UnitProgress): number => u.words.length - u.inDeck;

/** "Unit 3 of 24", for unit `i`. */
export const unitPlace = (p: CourseProgress, i: number): string => `Unit ${i + 1} of ${p.units.length}`;

/** A unit's name in full: "Unit 3: At a café". */
export const unitTitle = (p: CourseProgress, i: number): string => `Unit ${i + 1}: ${p.units[i].unit.title}`;

/** Where a course stands, in a line: the unit under way, or that there is none left to start. */
export const courseTitle = (p: CourseProgress): string =>
  p.current !== undefined ? unitTitle(p, p.current) : p.units.every((u) => u.done) ? 'Every unit is done' : "You've started every unit";

/** How many of a unit's words are studied, beside its name on Today. */
export const wordsStudied = (u: UnitProgress): string => `${u.started} of ${u.words.length}`;

/** What the learner can do about a unit's audio lesson that isn't heard yet: listen, or have it made. Undefined while it's being made. */
function lessonOpen(u: UnitProgress, lessons: readonly AudioLesson[]): string | undefined {
  const state = unitLesson(u, lessons)?.state;
  return state === 'making' ? undefined : state === 'ready' ? 'is ready' : 'can be made';
}

/**
 * The lines under a course's compact row on Today, one fact each: how many words to add when the deck lacks some of the
 * unit under way, then the first unit with an audio lesson to hear and the first with a check to take. The rest is on the
 * course's own screen (`courseRows`, `unitRow`).
 */
export function courseSummary(p: CourseProgress, records: readonly UnitCheckRecord[], lessons: readonly AudioLesson[] | null | undefined): string[] {
  const toAdd = p.current === undefined ? 0 : wordsToAdd(p.units[p.current]);
  const hear = lessonToHear(p, lessons);
  const lesson = hear === undefined || !lessons ? undefined : lessonOpen(p.units[hear], lessons);
  const check = checkToTake(p, records);
  return [
    ...(toAdd ? [toAdd === 1 ? '1 word to add' : `${toAdd} words to add`] : []),
    ...(lesson ? [`Unit ${hear! + 1}'s audio lesson ${lesson}`] : []),
    ...(check === undefined ? [] : [`Unit ${check + 1} check is ready`]),
  ];
}

/** A unit's row in the course screen's list of every unit (CourseUnits.tsx): where it stands, one fact a line, and its circle, full once its check is passed. */
export interface UnitRow { title: string; lines: string[]; fill: RowFill }

export function unitRow(p: CourseProgress, i: number, records: readonly UnitCheckRecord[], lessons: readonly AudioLesson[] | null | undefined): UnitRow {
  const u = p.units[i];
  const title = unitTitle(p, i);
  if (unitMet(u)) {
    const passed = unitPassed(checkRecord(records, p.language, u.unit.id));
    const check = checkRow(p, i, records);
    const lesson = lessons && !unitLesson(u, lessons)?.heard ? lessonOpen(u, lessons) : undefined;
    return {
      title, fill: passed ? 'full' : 'partial',
      lines: [
        ...(passed ? ['Check passed'] : []),
        ...(lesson ? [`Audio lesson ${lesson}`] : []),
        ...(passed ? [] : [check.missed ? check.detail : 'Unit check is ready']),
      ],
    };
  }
  if (!u.started) return { title, fill: 'empty', lines: p.units.findIndex((x) => !unitMet(x) && !x.started) === i ? ['Next'] : [] };
  return { title, fill: 'partial', lines: [...(i === p.current ? ['Learning now'] : []), `${wordsStudied(u)} words studied`] };
}

/** A button on the course card's Practice row: a tool the unit lists, and the `/tool` route's parameters that open it. */
export interface CourseToolButton {
  label: string;
  params: Record<string, string>;
}

/**
 * The Practice row's buttons for a unit (CourseUnit's `tools`), each opening its tool in the course's language and on
 * the mode or group it names: "Reading the script: Vowels". Journal and Sentences need Read & Listen, so they're left
 * out while it's off (`reader` false), as is a tool that doesn't come in the language.
 */
export function courseToolButtons(language: Language, unit: CourseUnit, reader: boolean): CourseToolButton[] {
  return unit.tools.flatMap(({ tool: id, mode, group }) => {
    const tool = toolById(id);
    if (!tool || !tool.languages.includes(language) || (!reader && (id === 'journal' || id === 'sentences'))) return [];
    const part = mode ? SCRIPT_MODE_LABELS[mode] : group ? HEARING[language]?.groups.find((g) => g.id === group)?.label : undefined;
    return [{
      label: part ? `${tool.title}: ${part}` : tool.title,
      params: { id, language, ...(mode ? { mode } : {}), ...(group ? { group } : {}) },
    }];
  });
}
