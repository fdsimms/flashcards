import { drillsPerDay, type DrillRules } from '../core/drillLimit';
import type { DeckParams, DeckSettings, Note } from '../core/types';
import type { Language } from '../reader/api';
import { correctedPoints } from './correctedPoints';
import { COURSES, courseFramePosition, coursePosition, courseUnitOf, TALK_KINDS } from './courses';
import { cardGroup } from './hearingCards';
import { lessonStepId } from './lessonFirst';
import { drillOfTags, drillStep, GRAMMAR_STEPS, isFormStep, lessonBefore, type DrillGroup, type DrillStep, type FramesStep, type GrammarStep, type HearingStep } from './skills';
import type { ToolId } from './tools';
import { isTalkStep } from './unitTalk';

/**
 * Which new drill cards get a day's places (`drillsPerDay`), since far more are usually waiting than can start: the ones
 * the language's course teaches first. A unit's grammar comes first, then its sentences, then the drills of the Practice
 * tools it lists (the time in the unit about the time), then its Listening and Replying cards, which use all of it. Without this the places went by when each card was added, which
 * put forty sentence frames, or a ladder of numbers, ahead of the next unit's grammar. A grammar point the learner was just
 * corrected on comes before all of it (correctedPoints.ts).
 */

/** The Practice tool whose unit says when a group's drills come. A group not here is placed by its lesson, or comes last. */
const TOOL_OF_GROUP: Partial<Record<DrillGroup, ToolId>> = {
  time: 'time', numbers: 'numbers', dates: 'dates', order: 'dates', money: 'money', counting: 'counting', contrast: 'mixups', hearing: 'hearing',
};

/** After everything a course teaches: a card no unit has a place for. Those keep the order they were added in. */
export const LAST = Number.MAX_SAFE_INTEGER;

const UNIT = 1_000_000;
const PART = 100_000;

/** A step's place in its language, lowest first; equal for steps with nothing to choose between them. */
export function drillRank(language: Language, step: DrillStep): number {
  const course = COURSES[language];
  if (step.group === 'grammar') {
    const point = (step as GrammarStep).point;
    const unit = courseUnitOf(language, step.id);
    if (unit !== undefined) return unit * UNIT + coursePosition(language, point)!;
    // No course, or a point it doesn't teach: the order its points are learned in, ahead of the other drills where there is no course.
    const at = GRAMMAR_STEPS.filter((s) => s.language === language).findIndex((s) => s.id === step.id);
    return (course?.length ?? 0) * UNIT + at;
  }
  if (step.group === 'frames') {
    const unit = courseUnitOf(language, step.id);
    return unit === undefined ? LAST : unit * UNIT + PART + courseFramePosition(language, (step as FramesStep).frame)!;
  }
  // One card, and it waits for words the learner already knows, so no unit holds it. First, since last of all it would never get a day's place.
  if (step.group === 'picture') return -1;
  if (isTalkStep(step)) return courseUnitOf(language, step.id)! * UNIT + 3 * PART + TALK_KINDS.indexOf(step.group);
  // A Which word fits set whose choice a lesson explains comes right after that lesson.
  const explained = step.group === 'contrast' ? drillStep(lessonBefore(step, language) ?? '') : undefined;
  if (explained) return drillRank(language, explained) + 0.5;
  // A typed drill comes with the unit whose lesson explains its form.
  const lesson = isFormStep(step) ? lessonStepId(step.language, step.tense) : undefined;
  const tool = TOOL_OF_GROUP[step.group];
  // A sound comes with the unit that names its kind of sound (Thai's tones, then its vowels), else with the first that lists Hearing sounds.
  const kind = step.group === 'hearing' ? cardGroup(language, (step as HearingStep).sound) : undefined;
  const named = kind ? course?.findIndex((u) => u.tools.some((t) => t.tool === tool && t.group === kind)) ?? -1 : -1;
  const unit = lesson ? courseUnitOf(language, lesson) : named >= 0 ? named : tool ? course?.findIndex((u) => u.tools.some((t) => t.tool === tool)) : undefined;
  return unit === undefined || unit < 0 ? LAST : unit * UNIT + 2 * PART;
}

/** A grammar card's place among the points its learner was last corrected on, newest first from 0; undefined for one they weren't. */
export function correctedPlace(language: Language, step: DrillStep): number | undefined {
  const at = step.group === 'grammar' ? correctedPoints(language).findIndex((p) => p.point === (step as GrammarStep).point) : -1;
  return at < 0 ? undefined : at;
}

/** A drill note's place: a point just corrected first, then the course's order (`drillRank`); last for a note that isn't one the app knows. */
export function noteRank(note: Pick<Note, 'tags'>): number {
  const drill = drillOfTags(note.tags);
  if (!drill) return LAST;
  const corrected = correctedPlace(drill.language, drill.step);
  return corrected === undefined ? drillRank(drill.language, drill.step) : corrected - PART;
}

/** What the queue is told about new drill cards: how many each deck starts a day, and which ones first. */
export const drillRules = (settings: Map<string, DeckSettings>, params: Map<string, DeckParams>): DrillRules => ({ perDay: (deck) => drillsPerDay(deck, settings, params), rank: noteRank });
