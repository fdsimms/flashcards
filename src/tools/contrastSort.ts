import type { Language } from '../reader/api';
import { contrastSet, showSentence, type ContrastSentence, type ContrastSet, type ShownSentence } from './contrasts';
import { FRENCH_SORTS } from './french/contrastSorts';
import { GERMAN_SORTS } from './german/contrastSorts';
import { GREEK_SORTS } from './greek/contrastSorts';
import { JAPANESE_SORTS } from './japanese/contrastSorts';
import { POLISH_SORTS } from './polish/contrastSorts';
import { RUSSIAN_SORTS } from './russian/contrastSorts';
import { SPANISH_SORTS } from './spanish/contrastSorts';
import { THAI_SORTS } from './thai/contrastSorts';

/**
 * Sorting: a Which word fits set (contrasts.ts) from the other side. The learner is given a meaning in English, one at a time,
 * and puts it on the pile of the word it goes with (หนาว or เย็น), which teaches the rule that a sentence with a gap only tests.
 * It is a step of the set's skill card, on a new one and after a missed sentence (`sortDue`), and a mode of Practice's Similar
 * words. Nothing about it reaches a rating. Pure.
 *
 * One meaning at a time and as a step of the card there was already, are the owner's choice from a mock (28 December 2026), over
 * every meaning at once on a board, and over a card type of its own.
 *
 * Writing a meaning (`<language>/contrastSorts.ts`): it is a sentence of the set in every way (contrasts.ts says how one is
 * written), but short, and it's the English that has to decide the pile, because that's all the learner is given: "Water from the
 * fridge", never a line that suits two of the words. Where English can't say it (a noun's gender), it names the word in
 * parentheses. Never one of the set's own sentences, which are asked right after. No speaker of its own: write about someone else.
 */

/** A language's meanings by set id. */
export type SortMeanings = Record<string, readonly ContrastSentence[]>;

export const CONTRAST_SORTS: Partial<Record<Language, SortMeanings>> = {
  th: THAI_SORTS, de: GERMAN_SORTS, fr: FRENCH_SORTS, el: GREEK_SORTS, pl: POLISH_SORTS, ru: RUSSIAN_SORTS, es: SPANISH_SORTS, ja: JAPANESE_SORTS,
};

/** How many meanings a sort deals, out of the set's eight or nine, so how many are left of each pile can't be counted. */
export const SORT_SIZE = 6;

/** A set with its meanings to sort in place of its sentences, and its language. None for a set that has none (the learner's own sentences, aspectExamples.ts). */
export function sortSet(setId: string): { set: ContrastSet; language: Language } | undefined {
  const found = contrastSet(setId);
  const meanings = found && CONTRAST_SORTS[found.language]?.[setId];
  return found && meanings?.length ? { set: { ...found.set, sentences: meanings }, language: found.language } : undefined;
}

export interface SortRun {
  setId: string;
  /** The meanings dealt (indices into the set's), in the order they first came up. */
  deal: readonly number[];
  /** Whether each was put on the right pile the first time, in `deal`'s order; undefined until it's been tried. */
  first: readonly (boolean | undefined)[];
  /** What is still to place, the one on screen first: a missed one goes to the end. */
  left: readonly number[];
  /** What has been placed, oldest first. */
  placed: readonly number[];
  /** The pile the one on screen was put on wrongly, until the learner has read why. */
  wrong?: number;
}

/** A new sort of a set: `SORT_SIZE` of its meanings in a random order, with something for every pile. Undefined for a set with none. */
export function drawSort(setId: string, random: () => number = Math.random): SortRun | undefined {
  const found = sortSet(setId);
  if (!found) return undefined;
  const { words, sentences } = found.set;
  const shuffled = shuffle(sentences.map((_, i) => i), random);
  const one = words.flatMap((_, pile) => shuffled.find((i) => sentences[i].answer === pile) ?? []);
  const rest = shuffled.filter((i) => !one.includes(i)).slice(0, Math.max(0, SORT_SIZE - one.length));
  const deal = shuffle([...one, ...rest], random);
  return { setId, deal, first: deal.map(() => undefined), left: deal, placed: [] };
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The pile a meaning goes on: the index of its word. */
export const pileOf = (run: SortRun, index: number): number | undefined => sortSet(run.setId)?.set.sentences[index]?.answer;

/** A meaning of the run as it is shown: its English, and once placed the phrase that says it. */
export function shownMeaning(run: SortRun, index: number): ShownSentence | undefined {
  const found = sortSet(run.setId);
  return found && showSentence(found.set, index, found.language);
}

/** Nothing is left to place. */
export const sortDone = (run: SortRun): boolean => !run.left.length;

/** The run once the meaning on screen is put on `pile`: placed where that's right, else held until `sortReadOn`. Unchanged when there's none to put. */
export function putOn(run: SortRun, pile: number): SortRun {
  const [on, ...left] = run.left;
  if (on === undefined || run.wrong !== undefined) return run;
  const right = pileOf(run, on) === pile;
  const at = run.deal.indexOf(on);
  const first = run.first.map((r, i) => (i === at && r === undefined ? right : r));
  return right ? { ...run, first, left, placed: [...run.placed, on] } : { ...run, first, wrong: pile };
}

/** The run once the learner has read why a pile was wrong: the meaning goes to the end, to be placed again. */
export function sortReadOn(run: SortRun): SortRun {
  if (run.wrong === undefined) return run;
  const [on, ...left] = run.left;
  const { wrong: _wrong, ...rest } = run;
  return { ...rest, left: [...left, on] };
}

/** How many went on the right pile the first time. */
export const sortedFirst = (run: SortRun): number => run.first.filter((r) => r === true).length;

/** Where in a card's round a sort is asked: before its first question, or after its last. */
export type SortSlot = 'before' | 'after';

/**
 * Whether a skill card's sort is up, and where. A new card has it before its first question, so the rule comes before the
 * sentences that test it; any other has it after its last one, when a sentence was missed. Once in a showing: `sorted` is one
 * already done. Taking the last mark back, or changing it to right, leaves nothing owed.
 */
export function sortDue(at: { newCard: boolean; results: readonly boolean[]; total: number; sorted: boolean }): SortSlot | undefined {
  if (at.sorted) return undefined;
  if (at.newCard) return at.results.length ? undefined : 'before';
  return at.results.length >= at.total && at.results.includes(false) ? 'after' : undefined;
}

/** The narrowest a pile can be before a phrase on it breaks into too many lines, at the ordinary text size. */
const PILE_MIN = 88;

/**
 * How many piles go side by side in `width` with `gap` between them, with text drawn `grown` times its size: all of them where
 * they fit, else two and two for four, else each a row of its own (three would leave one alone under the other two).
 */
export function pilesPerRow(piles: number, width: number, gap: number, grown: number): number {
  const fit = Math.floor((width + gap) / (PILE_MIN * grown + gap));
  return fit >= piles ? piles : piles === 4 && fit >= 2 ? 2 : 1;
}

/** Practice: the set to sort next, drawn from the half not sorted for longest. `recent` is every set sorted so far, newest last. */
export function nextSortSet(setIds: readonly string[], recent: readonly string[], random: () => number = Math.random): string | undefined {
  const waited = shuffle(setIds, random).sort((a, b) => recent.lastIndexOf(a) - recent.lastIndexOf(b));
  return waited[Math.floor(random() * Math.ceil(waited.length / 2))];
}
