import { sameList } from '../core/keptIndex';
import { atOnce } from '../core/slices';
import type { Note } from '../core/types';
import { courseWordsIn, type CourseCard } from './courses';
import { onFramesChanged } from './frames';
import { slotWordsSteps } from './slotWords';

/** The new words that come first, as `boostFor` takes them. */
export interface FirstWords {
  /** The ones waiting sentence frames and grammar cards could use (`slotWordsWanted`). */
  slotWords: ReadonlySet<string>;
  /** The ones each language's course wants next (`courseWordsIn`). */
  courseWords: ReadonlySet<string>;
}

/** Whether nothing read of a card has changed. */
const sameCard = (a: CourseCard, b: CourseCard): boolean => a === b
  || (a.id === b.id && a.noteId === b.noteId && !a.suspended === !b.suspended && !a.retired === !b.retired && a.sched.state === b.sched.state && a.sched.scheduledDays === b.sched.scheduledDays);

let last: { notes: readonly Note[]; cards: readonly CourseCard[]; found: FirstWords } | undefined;
/** How many times the frames in use have changed: the learner's own say which words a card could use, too. */
let framesAt = 0;
onFramesChanged(() => { framesAt++; last = undefined; });

/**
 * Both, part by part (`inSlices`), the last answer kept while the notes and what's read of the cards stay the same: a review
 * opened from the deck list has the words the list was just counted with, without going through every skill card again.
 */
export function* firstWordsSteps(notes: Iterable<Note>, cards: readonly CourseCard[]): Generator<void, FirstWords> {
  const all = [...notes];
  if (last && sameList(last.notes, all) && last.cards.length === cards.length && last.cards.every((c, i) => sameCard(c, cards[i]))) return last.found;
  const from = framesAt;
  const slotWords = yield* slotWordsSteps(all, cards);
  yield;
  const found = { slotWords, courseWords: courseWordsIn(all, cards) };
  // The frames can change between two slices; what was found with the old ones is used this once and not kept.
  if (from === framesAt) last = { notes: all, cards, found };
  return found;
}

export const firstWords = (notes: Iterable<Note>, cards: readonly CourseCard[]): FirstWords => atOnce(firstWordsSteps(notes, cards));
