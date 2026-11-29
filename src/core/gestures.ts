/**
 * Taps and swipes in Review (Settings, Decks and cards, Taps and swipes): what a tap on each third
 * of the card does, on the question and on the answer, and what a swipe left or right does on the
 * answer, as AnkiMobile lets you choose its tap areas and swipes. The defaults are what Review did
 * before it could be chosen: a tap on the question shows the answer, a tap on the answer does
 * nothing, and the swipes are Again and Good. Whether the card swipes at all is still "Swipe to
 * answer" (`Repo.swipeToRate`), which Practice's cards follow too. Up and down stay scrolling, which
 * a long card needs. The phone's own setting, never written to Anki.
 */

export type GestureAction = 'showAnswer' | 'again' | 'hard' | 'good' | 'easy' | 'undo' | 'replay' | 'bury' | 'flagRed' | 'mark' | 'none';

export interface GestureSettings {
  /** A tap on the question's left, middle and right third. */
  questionTaps: [GestureAction, GestureAction, GestureAction];
  /** A tap on the answer's left, middle and right third. */
  answerTaps: [GestureAction, GestureAction, GestureAction];
  swipeLeft: GestureAction;
  swipeRight: GestureAction;
}

export const GESTURE_ACTION_LABELS: Record<GestureAction, string> = {
  showAnswer: 'Show answer', again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy', undo: 'Undo',
  replay: 'Replay audio', bury: 'Bury card', flagRed: 'Flag red', mark: 'Mark note', none: 'Nothing',
};

/** What a tap on the question can do: show the answer, or something that leaves it unanswered. */
export const QUESTION_ACTIONS: GestureAction[] = ['showAnswer', 'undo', 'replay', 'bury', 'flagRed', 'mark', 'none'];
/** What a tap or swipe on the answer can do: a rating, or the same. */
export const ANSWER_ACTIONS: GestureAction[] = ['again', 'hard', 'good', 'easy', 'undo', 'replay', 'bury', 'flagRed', 'mark', 'none'];

/** The rating an action gives, for one that answers. */
export function gestureRating(action: GestureAction): 1 | 2 | 3 | 4 | undefined {
  return ({ again: 1, hard: 2, good: 3, easy: 4 } as const)[action as 'again'];
}

/** The defaults: Review as it was. */
export const DEFAULT_GESTURES: GestureSettings = {
  questionTaps: ['showAnswer', 'showAnswer', 'showAnswer'],
  answerTaps: ['none', 'none', 'none'],
  swipeLeft: 'again',
  swipeRight: 'good',
};

/**
 * The settings as stored (JSON), over the defaults: a missing or unreadable value, or an action that
 * doesn't belong on its side, keeps the default for it.
 */
export function gesturesFrom(stored: string | null | undefined): GestureSettings {
  const d = DEFAULT_GESTURES;
  let raw: Partial<Record<keyof GestureSettings, unknown>> = {};
  try { raw = stored ? JSON.parse(stored) : {}; } catch { /* keep the defaults */ }
  const pick = (v: unknown, allowed: GestureAction[], fallback: GestureAction) => (allowed.includes(v as GestureAction) ? (v as GestureAction) : fallback);
  const three = (v: unknown, allowed: GestureAction[], fallback: GestureSettings['questionTaps']) =>
    fallback.map((f, i) => pick(Array.isArray(v) ? v[i] : undefined, allowed, f)) as GestureSettings['questionTaps'];
  return {
    questionTaps: three(raw.questionTaps, QUESTION_ACTIONS, d.questionTaps),
    answerTaps: three(raw.answerTaps, ANSWER_ACTIONS, d.answerTaps),
    swipeLeft: pick(raw.swipeLeft, ANSWER_ACTIONS, d.swipeLeft),
    swipeRight: pick(raw.swipeRight, ANSWER_ACTIONS, d.swipeRight),
  };
}

/** Which third of the card a tap at `x` (0 at the left edge) of `width` falls in. */
export function tapThird(x: number, width: number): 0 | 1 | 2 {
  if (!(width > 0)) return 1;
  const f = x / width;
  return f < 1 / 3 ? 0 : f < 2 / 3 ? 1 : 2;
}
