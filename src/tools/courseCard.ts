import { grammarPoint } from '../core/grammar';
import type { AudioLesson, Language } from '../reader/api';
import { unitMet, unitTitle, type CourseCardState, type CourseProgress, type CourseUnit, type UnitProgress } from './courses';
import { ENGLISH_SLOT, FRAMES } from './frames';
import { HEARING } from './hearing';
import { SCRIPT_MODE_LABELS } from './script';
import { toolById } from './tools';
import { checkRecord, checkRow, checkToTake, unitPassed, type UnitCheckRecord } from './unitCheck';

/** One row of a course unit's page (src/ui/CourseUnitRows.tsx), as it reads. */
export interface CourseRow {
  id: string;
  kind: 'words' | 'grammar' | 'point' | 'frame' | 'check';
  title: string;
  /** What's under the title, one fact a line. */
  lines: string[];
  /** Done: the words all settled, or the card settled. */
  done: boolean;
  /** How far along the leading circle shows it: nothing reviewed yet, some of it, or all (`done`). */
  fill: RowFill;
  /** Its card is waiting for its turn in Review, so there is nothing to open or start yet. */
  locked: boolean;
  /** Not in the deck, or not coming up: the words to add, or a card its Skill cards switch would write or start again. */
  missing: boolean;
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

const grammarTitle = (points: boolean, frames: boolean) => (points && frames ? 'Grammar and sentences' : points ? 'Grammar' : 'Sentences');

/**
 * A unit's words row: how many are studied and how many learned, and how many to add when the deck lacks some and the
 * unit isn't finished. The circle fills when they're learned (a review a week or more out), which comes later than studying them.
 */
export const wordsRow = (u: UnitProgress, toAdd: number): CourseRow => ({
  id: 'words', kind: 'words', title: 'Words',
  lines: [`${u.started} of ${u.words.length} studied`, `${u.settled} of ${u.words.length} learned`, ...(toAdd ? [toAdd === 1 ? '1 word to add' : `${toAdd} words to add`] : [])],
  done: u.settled === u.words.length,
  fill: u.settled === u.words.length ? 'full' : u.started > 0 ? 'partial' : 'empty',
  locked: false,
  missing: u.inDeck < u.words.length,
});

/** A row for each of a unit's grammar points, then each of its sentence frames. */
export function grammarRows(u: UnitProgress): CourseRow[] {
  const card = (state: CourseCardState) => ({ lines: [CARD_DETAIL[state]], done: state === 'settled', fill: CARD_FILL[state], locked: state === 'waiting', missing: state === 'none' || state === 'stopped' });
  return [
    ...u.points.map((p): CourseRow => ({ id: p.point, kind: 'point', title: `Grammar: ${grammarPoint(p.point)?.name ?? p.point}`, ...card(p.state) })),
    ...u.frames.map((f): CourseRow => ({ id: f.frame, kind: 'frame', title: `Sentence: ${FRAMES.find((x) => x.id === f.frame)?.english.replace(ENGLISH_SLOT, '___') ?? f.frame}`, ...card(f.state) })),
  ];
}

/** The one row a unit's grammar points and frames fold into, which opens to `grammarRows`. Undefined with fewer than two: one needs no folding. */
export function grammarRow(u: UnitProgress): CourseRow | undefined {
  const rows = grammarRows(u);
  if (rows.length < 2) return undefined;
  const settled = rows.filter((r) => r.done).length;
  const missing = rows.filter((r) => r.missing).length;
  return {
    id: 'grammar', kind: 'grammar', title: grammarTitle(!!u.points.length, !!u.frames.length),
    lines: [`${settled} of ${rows.length} settled`, ...(missing ? [`${missing} not in Review`] : [])],
    done: settled === rows.length,
    fill: settled === rows.length ? 'full' : rows.some((r) => r.fill !== 'empty') ? 'partial' : 'empty',
    locked: false,
    missing: missing === rows.length,
  };
}

/** A lesson's words: at most what an audio lesson teaches. */
export const LESSON_PHRASES = 15;

/** The unit's audio lesson: the newest one made for its scene, if any. */
export const unitLesson = <L extends Pick<AudioLesson, 'scene'>>(u: UnitProgress, lessons: readonly L[]): L | undefined => lessons.find((l) => l.scene === u.unit.scene);

/** The unit Today's plan takes its Read from, and a story's next episode its words: the one under way. */
export const planUnit = (p: CourseProgress): UnitProgress | undefined => (p.current === undefined ? undefined : p.units[p.current]);

/** The unit whose scene Today's plan offers to act out: the last one before the unit under way, whose words and grammar are in Review. */
export const sceneUnit = (p: CourseProgress): UnitProgress | undefined => p.units.slice(0, p.current ?? p.units.length).at(-1);

/** The unit's words being studied, with their meanings, for the other person in its scene to work in (Situations). */
export const scenePhrases = (u: UnitProgress): { text: string; english: string }[] => u.words.filter((w) => w.started).map((w) => ({ text: w.word, english: w.meaning }));

/** The words an audio lesson for the unit is made from: its words being studied, then the rest it has in the deck, at most `LESSON_PHRASES`. */
export function lessonPhrases(u: UnitProgress): { text: string; english: string }[] {
  const inDeck = u.words.filter((w) => w.noteIds.length);
  return [...inDeck.filter((w) => w.started), ...inDeck.filter((w) => !w.started)].slice(0, LESSON_PHRASES).map((w) => ({ text: w.word, english: w.meaning }));
}

/** What the unit's Practice row says about its audio lesson (CoursePractice.tsx), once one has been asked for. `asking` while the request is on its way, before the server lists it. */
export function lessonLine(u: UnitProgress, lessons: readonly AudioLesson[] | null | undefined, asking = false): string | undefined {
  const state = lessons ? unitLesson(u, lessons)?.state : undefined;
  if (asking || state === 'making') return 'Making your audio lesson. This can take a few minutes.';
  if (state === 'failed') return "Couldn't make the audio lesson. Tap Audio lesson to try again.";
  return state === 'ready' && !unitLesson(u, lessons!)?.heard ? 'Your audio lesson is ready' : undefined;
}

/** The unit check row, last on the page: `lines` from `checkLines`. */
export const checkCourseRow = (lines: string[], done: boolean): CourseRow => ({ id: 'check', kind: 'check', title: 'Unit check', lines, done, fill: done ? 'full' : 'empty', locked: false, missing: false });

/** How many of a unit's words the deck doesn't have yet, for the words row's second line. */
export const wordsToAdd = (u: UnitProgress): number => u.words.length - u.inDeck;

/** "Unit 3 of 24", for unit `i`. */
export const unitPlace = (p: CourseProgress, i: number): string => `Unit ${i + 1} of ${p.units.length}`;

/** Where a course stands, in a line: the unit under way, or that there is none left to start. */
export const courseTitle = (p: CourseProgress): string =>
  p.current !== undefined ? unitTitle(p, p.current) : p.units.every((u) => u.done) ? 'Every unit is done' : "You've started every unit";

/** How many of a unit's words are studied, beside its name on Today. */
export const wordsStudied = (u: UnitProgress): string => `${u.started} of ${u.words.length}`;

/**
 * The lines under a course's compact row on Today, one fact each: how many words to add when the deck lacks some of the
 * unit under way, then the first unit with a check to take. The rest is on the course's own screen.
 */
export function courseSummary(p: CourseProgress, records: readonly UnitCheckRecord[]): string[] {
  const toAdd = p.current === undefined ? 0 : wordsToAdd(p.units[p.current]);
  const check = checkToTake(p, records);
  return [
    ...(toAdd ? [toAdd === 1 ? '1 word to add' : `${toAdd} words to add`] : []),
    ...(check === undefined ? [] : [`Unit ${check + 1} check is ready`]),
  ];
}

/** A unit's row in the course screen's list of every unit (CourseUnits.tsx): where it stands, one fact a line, and its circle, full once its check is passed. */
export interface UnitRow { title: string; lines: string[]; fill: RowFill }

export function unitRow(p: CourseProgress, i: number, records: readonly UnitCheckRecord[]): UnitRow {
  const u = p.units[i];
  const title = unitTitle(p, i);
  const passed = unitPassed(checkRecord(records, p.language, u.unit.id));
  const check = checkRow(p, i, records);
  const checked = passed ? ['Check passed'] : check.open ? [check.missed ? check.detail : 'Unit check is ready'] : [];
  if (unitMet(u)) return { title, fill: passed ? 'full' : 'partial', lines: checked };
  if (!u.started) return { title, fill: 'empty', lines: p.units.findIndex((x) => !unitMet(x) && !x.started) === i ? ['Next'] : [] };
  return { title, fill: passed ? 'full' : 'partial', lines: [...(i === p.current ? ['Learning now'] : []), `${wordsStudied(u)} words studied`, ...checked] };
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
