import { isOmnilanguage } from './cards';
import { lookalikeIndexSteps } from './lookalikes';
import { atOnce } from './slices';
import { soundAlikeIndexSteps } from './soundAlikes';
import { wantedLinesSteps } from './synonyms';
import type { Note } from './types';

/** Whether two lists hold the very same things in the same order. */
export const sameList = <T>(a: readonly T[], b: readonly T[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * `build` over the notes of a collection it `reads`, its last answer kept until one of them changes: a note is replaced when
 * it's edited, never changed in place, and one that hasn't been is the same object at every read (src/db/noteKeeper.ts).
 * So the deck list's count, each review opened after it and a skill card released in one share it.
 */
export function keptFor<T>(reads: (note: Note) => boolean, build: (words: readonly Note[]) => Generator<void, T>): (notes: Iterable<Note>) => Generator<void, T> {
  let last: { words: readonly Note[]; found: T } | undefined;
  return function* kept(notes) {
    const words = [...notes].filter(reads);
    if (last && sameList(last.words, words)) return last.found;
    const found = yield* build(words);
    last = { words, found };
    return found;
  };
}

/** `lookalikeIndex` of a collection, kept, a note at a time (`inSlices`). Read it, never change it. */
export const lookalikesSteps = keptFor(isOmnilanguage, lookalikeIndexSteps);
export const lookalikesOf = (notes: Iterable<Note>): ReadonlyMap<string, ReadonlySet<string>> => atOnce(lookalikesSteps(notes));

const wantedSteps = keptFor(isOmnilanguage, wantedLinesSteps);
/** `wantedLines` of a collection, kept. Read it, never change it. */
export const wantedLinesOf = (notes: Iterable<Note>): ReadonlyMap<string, string> => atOnce(wantedSteps(notes));

const soundSteps = keptFor((n) => !!n.fields.Pronunciation || !!n.fields.KanaReading, soundAlikeIndexSteps);
/** `soundAlikeIndex` of a collection, kept. Read it, never change it. */
export const soundAlikesIn = (notes: Iterable<Note>): ReadonlyMap<string, readonly Note[]> => atOnce(soundSteps(notes));

/** What a review reads of the words as it opens and the deck list doesn't, worked out ahead of it (`inSlices`). */
export function* readForReview(notes: readonly Note[]): Generator<void, void> {
  yield* wantedSteps(notes);
  yield* soundSteps(notes);
}
