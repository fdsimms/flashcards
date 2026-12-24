// Audio lessons (docs/read-and-listen/architecture.md, Audio lessons): what the lessons screen and
// its player say about a lesson, and the arithmetic of the player's skip buttons. A lesson is made
// by the server in the background and played as one MP3; nothing here grades a card or writes a
// note. Pure, so it's tested.
import type { Speaker } from '../core/speaker';
import type { AudioLesson, Language, LessonReview, LessonStage } from './api';
import { stepsAt, type StageStep } from './making';

/** The languages the server makes lessons in (server lesson_service.LESSON_LANGUAGES): the shelf offers lessons only in these. */
export const LESSON_LANGUAGES: readonly Language[] = ['fr', 'th', 'es', 'de', 'ru', 'el', 'pl', 'nb', 'ja'];

/** While a lesson is being made, check back this often. */
export const POLL_MS = 5_000;

/** How far the player's skip buttons move, to replay the phrase that was just missed. */
export const SKIP_SECONDS = 15;

export function lessonsOffered(language: Language): boolean {
  return LESSON_LANGUAGES.includes(language);
}

/** Whether any lesson is still being written or spoken, so the list is asked for again. */
export function anyMaking(lessons: readonly AudioLesson[]): boolean {
  return lessons.some((l) => l.state === 'making');
}

/** "1:26", for a position or a length in seconds. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** The position after skipping `by` seconds (negative goes back), kept inside the lesson. */
export function skipTo(position: number, by: number, duration: number): number {
  const end = duration > 0 ? duration : Infinity;
  return Math.min(end, Math.max(0, position + by));
}

/** How far into a lesson (0 to 1) a position is; 0 while the length isn't known. */
export function progressOf(position: number, duration: number): number {
  return duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0;
}

/** The position a finger at `x` points to on a scrubber `width` wide, kept inside the lesson. */
export function scrubTo(x: number, width: number, duration: number): number {
  return width > 0 && duration > 0 ? progressOf(x / width, 1) * duration : 0;
}

/** Whether the player is at the end, so Play starts the lesson over rather than doing nothing. */
export function atEnd(position: number, duration: number): boolean {
  return duration > 0 && position >= duration - 0.5;
}

/**
 * Whether the player's place is one to keep. A recording that hasn't loaded, or never will with no connection,
 * is at exactly 0, and keeping that would lose where it was left. A text's place is a line, known from the start.
 */
export const hasPlace = (at: { kind: 'text' } | { kind: 'lesson' | 'episode'; seconds: number }): boolean => at.kind === 'text' || at.seconds > 0;

/** "Nov 15", from the server's timestamp. */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** What a lesson being made goes through, in order, as the list says it. */
export const LESSON_STAGES: readonly { stage: LessonStage; label: string }[] = [
  { stage: 'writing', label: 'Writing the phrases' },
  { stage: 'recording', label: 'Recording the voices' },
  { stage: 'joining', label: 'Joining the audio' },
];

/** The steps with where the lesson is: those before its stage done, its own now, the rest to come. A missing or unknown stage is the first. */
export function stageSteps(stage: LessonStage | undefined): StageStep[] {
  return stepsAt(LESSON_STAGES, stage);
}

/** How long a finished lesson is, "14 min". */
export const lessonLength = (lesson: AudioLesson): string => `${Math.max(1, Math.round(lesson.duration_ms / 60_000))} min`;

/** The day a lesson was made, "Dec 22", or '' when the server didn't say. */
export const lessonDate = (lesson: AudioLesson): string => shortDate(lesson.created_at);

/** The lines under a lesson's name: how it's going, why it failed, or how long it is and when it was made. */
export function lessonDetail(lesson: AudioLesson): string {
  if (lesson.state === 'making') return stageSteps(lesson.stage).find((s) => s.status === 'now')!.label + '.';
  if (lesson.state === 'failed') return lesson.error || "Couldn't make this lesson. Try again.";
  return [lessonLength(lesson), lessonDate(lesson)].filter(Boolean).join('\n');
}

/** A narrator voice as kept, or '' (the server's own) for anything that isn't an English Azure voice's name. */
export function parseNarrator(raw: string | null): string {
  return raw !== null && /^en-[A-Za-z]{2,4}-[A-Za-z0-9:.-]+$/.test(raw.trim()) ? raw.trim() : '';
}

/** The polite ending a Thai lesson is made for: khrap (ครับ, a man's) or kha (ค่ะ, a woman's). */
export type Particle = 'khrap' | 'kha';

/** The ending for Speaking about yourself (src/core/speaker.ts): ค่ะ for feminine forms, and ครับ otherwise, the server's own default until one is chosen. */
export function particleOf(speaker: Speaker | null): Particle {
  return speaker === 'feminine' ? 'kha' : 'khrap';
}

/** About how long a review of `phrases` runs: each asked twice, about 8 seconds a time. */
export function reviewMinutes(phrases: number): number {
  return Math.max(1, Math.round((phrases * 2 * 8) / 60));
}

/** The line on the review card: how many phrases, from how many lessons, and why they're there. */
export function reviewDetail(review: LessonReview): string {
  return `${reviewSource(review)}: the ones you asked to hear again or answered slowly.`;
}

/** How many phrases from how many lessons, the Listen tab's Review row: "9 phrases from 3 earlier lessons". */
export function reviewSource(review: LessonReview): string {
  const n = review.phrases;
  const from = review.lessons.length;
  return `${n} ${n === 1 ? 'phrase' : 'phrases'} from ${from === 1 ? 'an earlier lesson' : `${from} earlier lessons`}`;
}
