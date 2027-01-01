import { isOmnilanguage } from './cards';
import { studyDayStart } from './day';
import type { Card, Note } from './types';

/**
 * Whether Good on this card's first answer leaves the learning steps at once (`AnswerContext.goodGraduates`), because
 * the word is already known from its other cards: answered right on sight, a card of a known word has nothing for a
 * step a few minutes later to catch, and the steps are a good part of what a word's second and third cards cost. The
 * owner's choice, 1 January 2027, over keeping Anki's steps for every new card.
 *
 * - Only the first answer. A card missed or found hard goes through its steps as Anki's do, Good on it included.
 * - Known: every card of the note that has been studied is a review. One still on its steps, forgotten and being
 *   relearned, or suspended (a leech) says the word isn't.
 * - None of them answered today: that would have shown the answer a little earlier, so Good wouldn't mean much.
 * - Omnilanguage notes only, whose cards all ask the same word. Another note type's cards can each ask something else
 *   (a country's capital and its flag, a cloze's gaps).
 *
 * `cards` are the note's cards, or any list with them in it. Anki and the MCP answer with Anki's own steps.
 */
export function goodSkipsSteps(card: Card, note: Note | undefined, cards: readonly Card[], now: Date, dayStartsAtHour: number): boolean {
  if (card.sched.state !== 0 || !note || !isOmnilanguage(note)) return false;
  const today = studyDayStart(now, dayStartsAtHour).getTime();
  let known = false;
  for (const c of cards) {
    if (c.noteId !== card.noteId || c.id === card.id || c.retired || c.sched.state === 0) continue;
    if (c.suspended || c.sched.state !== 2) return false;
    if (c.sched.lastReview && new Date(c.sched.lastReview).getTime() >= today) return false;
    known = true;
  }
  return known;
}
