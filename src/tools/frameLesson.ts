import type { Language } from '../reader/api';
import { drawFrameQuestion, frameQuestionKey, frameSaying, GAP, type FrameFiller, type FrameQuestion } from './frames';

/**
 * A frame's lesson: what its card opens with while the card is new, and from the card's menu. It shows the pattern with the slot
 * left blank, the pattern's own `lesson` text when it has one, and a few sentences made from the same frame with the deck's words.
 * Like the grammar point's lesson (grammarCards.ts), it never rates or schedules: it is read, and the learner's tap is the rating.
 */

/** How many examples a frame's lesson shows. */
export const FRAME_LESSON_EXAMPLES = 3;

/** The lesson's examples: up to `FRAME_LESSON_EXAMPLES` sentences of this frame, each with a different word. */
export function frameLessonExamples(language: Language, frameId: string, fillers: readonly FrameFiller[], random: () => number = Math.random): FrameQuestion[] {
  const out: FrameQuestion[] = [];
  const seen = new Set<string>();
  // A few tries past the count: a draw can repeat a word when the frame has few that fit.
  for (let i = 0; i < FRAME_LESSON_EXAMPLES * 4 && out.length < FRAME_LESSON_EXAMPLES; i++) {
    const q = drawFrameQuestion(language, frameId, fillers, out[out.length - 1], random);
    if (!q) return out;
    if (seen.has(frameQuestionKey(q))) continue;
    seen.add(frameQuestionKey(q));
    out.push(q);
  }
  return out;
}

/** What the lesson's heading shows of a frame: the pattern split around its slot, the English with a blank for the word, and the written lesson. */
export interface FrameLessonHead { before: string; after: string; roman?: { before: string; after: string }; english: string; lesson?: string }

export function frameLessonHead(language: Language, frameId: string): FrameLessonHead | undefined {
  const saying = frameSaying(language, frameId);
  if (!saying) return undefined;
  const cut = (text: string): [string, string] => { const i = text.indexOf(GAP); return i < 0 ? [text, ''] : [text.slice(0, i), text.slice(i + GAP.length)]; };
  const [before, after] = cut(saying.pattern.text);
  const roman = saying.pattern.roman === undefined ? undefined : (([rb, ra]) => ({ before: rb, after: ra }))(cut(saying.pattern.roman));
  return { before, after, roman, english: saying.english.replace('{}', '___'), lesson: saying.pattern.lesson };
}
