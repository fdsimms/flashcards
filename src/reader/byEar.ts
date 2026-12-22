// The easy text to listen to that Today's plan can bring (docs/read-and-listen/architecture.md, "Today's
// plan"; server/reader by_ear.py): it opens with its words hidden, and once every line has been heard its
// own questions are asked before the words show, so what's answered is what was understood by ear. The
// questions and answers are in English here, though the text has them in its own language too: read in the
// language, they would be a reading test, and give away words of the text. The result is logged with the
// reading (`ear_right` of `ear_asked`) for Your level, and nothing here grades a card or moves the
// difficulty of new texts. Pure, so it's tested; ReaderByEar.tsx shows it.
import type { ReaderText } from './api';
import { checkScore, isRight, textQuestions, type CheckPicks, type CheckQuestion, type Random } from './check';

/** The most questions asked by ear: all a text is written with (QUESTIONS in the server's comprehension.py). */
const EAR_QUESTIONS = 3;

export type EarQuestion = Extract<CheckQuestion, { kind: 'text' }>;

/** Whether a text is one to listen to first, opened as new: one opened again from Past texts reads like any other. */
export const isEarText = (text: Pick<ReaderText, 'reason'>, review: boolean): boolean => text.reason === 'ear' && !review;

/** What's asked once the text has been heard; empty for a text with no questions, whose words then just show. */
export const earQuestions = (text: ReaderText, random: Random = Math.random): EarQuestion[] => textQuestions(text, random, EAR_QUESTIONS);

export interface EarResult {
  right: number;
  asked: number;
  /** "You got it by ear", or "2 of 3 by ear". */
  headline: string;
  /** Each one missed: the question, its answer and the line (by position) that says it. */
  missed: { key: string; question: string; answer: string; line: number }[];
}

export function earResult(questions: readonly EarQuestion[], picks: CheckPicks): EarResult {
  const { right, asked } = checkScore([...questions], picks);
  return {
    right,
    asked,
    headline: right === asked ? 'You got it by ear' : `${right} of ${asked} by ear`,
    missed: questions.filter((q) => !isRight(q, picks)).map((q) => ({ key: q.key, question: q.english, answer: q.choices[q.answer].english, line: q.line })),
  };
}

/** "98% of its words are ones you know" */
export const knownShare = (coverage: number): string => `${Math.round(coverage * 100)}% of its words are ones you know`;

/** How wide a hidden line's bar is, 0 to 1: longer for a line that says more, never too short to see. */
export function barWidths(lines: readonly { words: readonly { text: string }[] }[]): number[] {
  const lengths = lines.map((l) => l.words.reduce((n, w) => n + w.text.length, 0));
  const longest = Math.max(1, ...lengths);
  return lengths.map((n) => 0.35 + 0.65 * (n / longest));
}
