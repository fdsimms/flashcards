// One reading of one text: what was looked up, what was marked unknown, and how long it took.
// Pure, so it's tested; the reader screen holds one of these in state.
import type { ReaderText, ReadingLog } from './api';
import { countedSeconds, running, setRunning, type Stopwatch } from './activeTime';
import type { Quiz } from './guess';

/** A quiz as it was answered: its four choices and the one picked (null for "I don't know"), so a second tap on the word shows the same record instead of asking again. */
export type QuizAnswer = { quiz: Quiz; picked: number | null };

export type Session = {
  textId: number;
  /** Time the text was in front of the learner or playing (activeTime.ts), not the time since it opened. */
  watch: Stopwatch;
  glossed: string[];
  flagged: string[];
  quizRight: string[]; // words answered right in the meaning quiz
  quizWrong: string[]; // words answered wrong, or given up on
  quizAnswers: Record<string, QuizAnswer>; // each answered word's quiz and pick, the latest answer
  audioSpeed: number | null; // the speed audio last played at, if it played at all
  listenOnly: boolean; // heard, and none of it read
  /** Seconds heard so far with the words hidden (Listen before reading), and the count of seconds when they were last hidden (null while they show). */
  listened: number;
  hiddenFrom: number | null;
};

export function startSession(text: ReaderText, now: number): Session {
  return { textId: text.id, watch: running(now), glossed: [], flagged: [], quizRight: [], quizWrong: [], quizAnswers: {}, audioSpeed: null, listenOnly: false, listened: 0, hiddenFrom: null };
}

export function lookUp(session: Session, word: string): Session {
  return session.glossed.includes(word) ? session : { ...session, glossed: [...session.glossed, word] };
}

/** A quiz answer on a word: the latest answer for a word is the one kept. A record only, never a lookup or a grade. */
export function answerQuiz(session: Session, word: string, right: boolean, answer: QuizAnswer): Session {
  const without = (list: string[]) => list.filter((w) => w !== word);
  const quizAnswers = { ...session.quizAnswers, [word]: answer };
  return right
    ? { ...session, quizAnswers, quizRight: [...without(session.quizRight), word], quizWrong: without(session.quizWrong) }
    : { ...session, quizAnswers, quizWrong: [...without(session.quizWrong), word], quizRight: without(session.quizRight) };
}

export function toggleFlag(session: Session, word: string): Session {
  const flagged = session.flagged.includes(word)
    ? session.flagged.filter((w) => w !== word)
    : [...session.flagged, word];
  return { ...session, flagged };
}

export function heard(session: Session, speed: number): Session {
  return session.audioSpeed === speed ? session : { ...session, audioSpeed: speed };
}

export function listenedOnly(session: Session): Session {
  return session.listenOnly ? session : { ...session, listenOnly: true };
}

/** The words were hidden (Listen before reading) or shown: time with them hidden is listening. */
export function setHidden(session: Session, hidden: boolean, now: number): Session {
  if (hidden === (session.hiddenFrom !== null)) return session;
  return hidden
    ? { ...session, hiddenFrom: activeSeconds(session, now) }
    : { ...session, listened: listenedSeconds(session, now), hiddenFrom: null };
}

/** How much of the session's time was spent listening with the words hidden, in whole seconds. */
export function listenedSeconds(session: Session, now: number): number {
  const seconds = activeSeconds(session, now);
  if (session.listenOnly) return seconds;
  return session.listened + (session.hiddenFrom === null ? 0 : seconds - session.hiddenFrom);
}

/** The app went to the background with nothing playing (`on` false), or came back, or sound started or stopped. */
export function setActive(session: Session, on: boolean, now: number): Session {
  const watch = setRunning(session.watch, on, now);
  return watch === session.watch ? session : { ...session, watch };
}

/** How long the text has been read or listened to, in whole seconds. */
export function activeSeconds(session: Session, now: number): number {
  return countedSeconds(session.watch, now);
}

export function isFlagged(session: Session, word: string): boolean {
  return session.flagged.includes(word);
}

export function toLog(
  session: Session,
  now: number,
  finished: boolean,
  check: { right: number; asked: number } | null = null,
  /** What was answered by ear, before the words showed (byEar.ts). */
  ear: { right: number; asked: number } | null = null,
): ReadingLog {
  const listened = listenedSeconds(session, now);
  return {
    ...(ear && ear.asked > 0 ? { ear_right: ear.right, ear_asked: ear.asked } : {}),
    ...(check && check.asked > 0 ? { check_right: check.right, check_asked: check.asked } : {}),
    ...(session.quizRight.length > 0 ? { quiz_right: session.quizRight } : {}),
    ...(session.quizWrong.length > 0 ? { quiz_wrong: session.quizWrong } : {}),
    finished,
    words_glossed: session.glossed,
    words_flagged: session.flagged,
    audio_speed: session.audioSpeed,
    listen_only: session.listenOnly,
    seconds: activeSeconds(session, now),
    ...(listened > 0 ? { listened_seconds: listened } : {}),
  };
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
