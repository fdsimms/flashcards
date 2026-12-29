import { heldNowSteps } from '../core/answerHolds';
import { lookalikesSteps } from '../core/keptIndex';
import { seenEvents, seenSince } from '../core/lookalikes';
import { quietHeldIds } from '../core/quietMode';
import { inSlices } from '../core/slices';
import type { Card, DeckSettings, Note } from '../core/types';
import type { Repo } from '../db/repo';
import { readWordsSteps } from '../tools/readWords';
import { heldForLessonsSteps } from '../tools/tableHolds';

/**
 * The cards held back, for the deck list's counts: the same `heldNow` Review applies when it builds its
 * queue (`sessionBuildSteps`), from the answers and practice that can matter: lookalikes of a word just
 * seen, reverse cards waiting for their word, compounds waiting for their parts, a series' later words,
 * the cards a lesson holds (`heldForLessons`), and every card that is only heard while Quiet mode is on (`quietHeldIds`).
 * It goes through the whole collection, so it's done in slices: a tap somewhere else waits for a part of it at most.
 */
export async function loadHeld(repo: Repo, a: {
  notes: Note[];
  cards: Card[];
  settings: Map<string, DeckSettings>;
  now: Date;
  dayStartsAtHour: number;
  /** Whether Quiet mode is on, as Review applies it (`quietActive`). */
  quiet: boolean;
}): Promise<Set<string>> {
  const since = seenSince(a.now, a.dayStartsAtHour);
  const [recent, practice, tables] = await Promise.all([
    repo.listReviews(since), repo.listPractice(since),
    // Unread, no table holds anything, as in Review (useTableState).
    Promise.all([repo.formTablesDone(), repo.formTableDays()]).then(([done, days]) => ({ done, days })).catch(() => undefined),
  ]);
  const index = await inSlices(lookalikesSteps(a.notes));
  await inSlices(readWordsSteps(a.notes));
  const notes = new Map(a.notes.map((n) => [n.id, n]));
  const held = await inSlices(heldNowSteps(a.cards, {
    notes,
    deckOf: new Map(a.notes.map((n) => [n.id, n.deck])),
    index,
    events: seenEvents(recent, new Map(a.cards.map((c) => [c.id, c.noteId])), practice),
    settings: a.settings,
    now: a.now,
    dayStartsAtHour: a.dayStartsAtHour,
  }));
  if (a.quiet) for (const id of quietHeldIds(a.cards, notes, await repo.listNoteTypes(), true)) held.add(id);
  for (const id of (await inSlices(heldForLessonsSteps(a.cards, notes, tables, a.now, a.dayStartsAtHour))).held) held.add(id);
  return held;
}
