import { grammarPoint } from '../core/grammar';
import type { AudioLesson } from '../reader/api';
import type { Language } from '../reader/api';
import type { CourseCardState, CourseProgress, CourseUnit, UnitProgress } from './courses';
import { ENGLISH_SLOT, FRAMES } from './frames';
import { HEARING } from './hearing';
import { SCRIPT_MODE_LABELS } from './script';
import { toolById } from './tools';
import { checkOpens, UNIT_LOCKED, type CheckRow } from './unitCheck';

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
  /** Not in the deck: the words to add, or a card its Skill cards switch would write. */
  missing: boolean;
  /** Something is being made for it, so the row shows a spinner where its tap would be. */
  busy?: boolean;
  /** A second fact, on its own line under `detail`: what the leading circle is waiting on. */
  note?: string;
}

/** How full a row's leading circle is drawn. */
export type RowFill = 'empty' | 'partial' | 'full';

/** A card's state as the circle shows it: a card being learned is partway, a settled one is full. */
const CARD_FILL: Record<CourseCardState, RowFill> = { none: 'empty', waiting: 'empty', new: 'empty', learning: 'partial', settled: 'full' };

/** What a grammar point's or a frame's card is doing, as the row says it. */
const CARD_DETAIL: Record<CourseCardState, string> = {
  none: 'Not in your deck. Add it in Skill cards.',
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
    detail: CARD_DETAIL[p.state], done: p.state === 'settled', fill: CARD_FILL[p.state], locked: p.state === 'waiting', missing: p.state === 'none',
  }));
  const frames = u.frames.map((f): CourseRow => ({
    id: f.frame, kind: 'frame', title: `Sentence: ${FRAMES.find((x) => x.id === f.frame)?.english.replace(ENGLISH_SLOT, '___') ?? f.frame}`,
    detail: CARD_DETAIL[f.state], done: f.state === 'settled', fill: CARD_FILL[f.state], locked: f.state === 'waiting', missing: f.state === 'none',
  }));
  // Like the unit check, the scene waits until the unit's words and grammar are in Review.
  const open = checkOpens(u);
  const scene: CourseRow = { id: 'scene', kind: 'scene', title: 'Situations', detail: u.unit.scene, ...(open ? {} : { note: UNIT_LOCKED }), done: false, fill: 'empty', locked: !open, missing: false };
  return [words, ...points, ...frames, scene];
}

/** A lesson's words: at most what an audio lesson teaches. */
export const LESSON_PHRASES = 15;

/** The unit's audio lesson: the newest one made for its scene, if any. */
export const unitLesson = (u: UnitProgress, lessons: readonly AudioLesson[]): AudioLesson | undefined => lessons.find((l) => l.scene === u.unit.scene);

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
  if (!checkOpens(u) && !(lessons && unitLesson(u, lessons)?.state === 'ready')) return { ...row, locked: true, detail: UNIT_LOCKED, done: false, fill: 'empty' };
  if (lessons === null) return { ...row, detail: 'Uses Read & Listen. Turn it on in Settings, Read & Listen.', done: false, fill: 'empty' as const };
  const lesson = lessons && unitLesson(u, lessons);
  if (asking || lesson?.state === 'making') return { ...row, detail: 'Making your lesson. This can take a few minutes.', done: false, fill: 'empty', busy: true };
  if (!lesson) return { ...row, detail: lessons ? "Tap to make a lesson from this unit's words" : 'Looking for it', done: false, fill: 'empty' };
  if (lesson.state === 'failed') return { ...row, detail: "Couldn't be made. Tap to try again.", done: false, fill: 'empty' };
  return { ...row, detail: lesson.heard ? 'Done' : 'Ready. Tap to listen.', done: !!lesson.heard, fill: lesson.heard ? 'full' : 'empty' };
}

/** The unit check row, last on the card (unitCheck.ts's `checkRow`). */
export const checkCourseRow = (r: CheckRow): CourseRow => ({ id: 'check', kind: 'check', title: r.title, detail: r.detail, done: r.done, fill: r.done ? 'full' : 'empty', locked: false, missing: false });

/** How many of a unit's words the deck doesn't have yet, for the words row's second line. */
export const wordsToAdd = (u: UnitProgress): number => u.words.length - u.inDeck;

/** "Unit 3 of 24", or undefined once every unit is done. */
export function unitPlace(p: CourseProgress): string | undefined {
  return p.current === undefined ? undefined : `Unit ${p.current + 1} of ${p.units.length}`;
}

/**
 * The lines under a course's compact row on Today, one fact each: how many words are studied, how many to add when the deck
 * lacks some, and that the unit check is ready. The rest of the unit is on the course's own screen (`courseRows`).
 */
export const wordsStudied = (u: UnitProgress): string => `${u.started} of ${u.words.length}`;

export function courseSummary(u: UnitProgress | undefined, check?: CheckRow): string[] {
  if (!u) return [];
  const toAdd = wordsToAdd(u);
  return [
    ...(toAdd ? [toAdd === 1 ? '1 word to add' : `${toAdd} words to add`] : []),
    ...(check?.open && !check.done ? ['Unit check is ready'] : []),
  ];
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
