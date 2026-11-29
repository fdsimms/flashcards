/**
 * Anki's Auto Advance (23.12+; aqt's reviewer.py): turned on for a session from Review's menu, it
 * shows the answer once the question has been up the preset's seconds, then does the preset's answer
 * action once the answer has been up its seconds. With "Wait for audio" a side that's still playing
 * its sounds when the time runs out moves on once they end. useAutoAdvance.ts runs it.
 */
export interface AutoAdvance {
  /** Seconds the question is shown before its action; 0 is never. */
  questionSecs: number;
  /** Seconds the answer is shown before its action; 0 is never. */
  answerSecs: number;
  questionAction: 'showAnswer' | 'reminder';
  answerAction: 'bury' | 'again' | 'hard' | 'good' | 'reminder';
  waitForAudio: boolean;
}

// Anki's enums by number (deck_config.proto's QuestionAction and AnswerAction); one out of range is its first, as aqt reads it.
const QUESTION_ACTIONS: AutoAdvance['questionAction'][] = ['showAnswer', 'reminder'];
const ANSWER_ACTIONS: AutoAdvance['answerAction'][] = ['bury', 'again', 'good', 'hard', 'reminder'];

/** A preset's Auto Advance settings as Anki stores them (numbers for the actions). */
export function autoAdvanceOf(c: { questionSecs: number; answerSecs: number; questionAction: number; answerAction: number; waitForAudio: boolean }): AutoAdvance {
  return {
    questionSecs: Math.max(0, c.questionSecs),
    answerSecs: Math.max(0, c.answerSecs),
    questionAction: QUESTION_ACTIONS[c.questionAction] ?? 'showAnswer',
    answerAction: ANSWER_ACTIONS[c.answerAction] ?? 'bury',
    waitForAudio: c.waitForAudio,
  };
}

/** What the side on screen waits for: its seconds and what happens then. Undefined when the preset sets none for it. */
export function autoAdvanceStep(a: AutoAdvance | undefined, revealed: boolean): { secs: number; action: AutoAdvance['questionAction'] | AutoAdvance['answerAction'] } | undefined {
  if (!a) return undefined;
  const secs = revealed ? a.answerSecs : a.questionSecs;
  return secs > 0 ? { secs, action: revealed ? a.answerAction : a.questionAction } : undefined;
}

/**
 * Whether the side moves on now: its time is up and, with "Wait for audio", nothing is playing (Anki
 * holds it until the sounds end, then acts at once).
 */
export function autoAdvanceDue(o: { elapsedMs: number; secs: number; waitForAudio: boolean; audioPlaying: boolean }): boolean {
  return o.elapsedMs >= o.secs * 1000 && !(o.waitForAudio && o.audioPlaying);
}

/** The rating an answer action gives, for one that answers. */
export function autoAdvanceRating(action: AutoAdvance['answerAction']): 1 | 2 | 3 | undefined {
  return action === 'again' ? 1 : action === 'hard' ? 2 : action === 'good' ? 3 : undefined;
}
