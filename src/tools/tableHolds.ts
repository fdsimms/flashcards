import { studyDayKey } from '../core/day';
import { isSettled } from '../core/progress';
import { isBuried, isDue, studiable } from '../core/queue';
import { GRAMMAR_STEP_PREFIX, setAsideOf } from '../core/skillTag';
import type { Card, Note } from '../core/types';
import { conjugationTable, tableKey, tableTense } from './conjugationTables';
import { noteRank } from './drillOrder';
import { pointMissing } from './grammarCards';
import { neededPoints, wordsToCome } from './lessonFirst';
import { drillOfTags, fillerOf, languageOfDeck, skillLanguageDeck, type GrammarStep, type SkillCardState } from './skills';

/** The tables practiced (`tableKey`), and the study day a new one was last practiced or put off. */
export interface TableState {
  done: readonly string[];
  day?: string;
}

/**
 * Grammar cards started before what they're built on was known well (`neededPoints`): θα is made from the simple past's
 * stem. One not started is suspended for that (`holdable`); one already started stays out of reviews here, with its
 * progress, until the earlier point has settled. A card that has settled itself is never held.
 */
export function heldForGrammar(cards: readonly Card[], notes: ReadonlyMap<string, Note>): Set<string> {
  const points = cards.flatMap((card) => {
    const note = notes.get(card.noteId);
    const drill = note && !card.retired ? drillOfTags(note.tags) : undefined;
    return note && drill?.step.group === 'grammar' ? [{ card, note, drill }] : [];
  });
  const early = points.filter((p) => p.card.sched.state !== 0 && !isSettled(p.card));
  if (!early.length) return new Set();
  const toCome = wordsToCome(notes.values(), cards, (n, deck) => fillerOf(n, languageOfDeck(deck)?.language));
  const states = points.map(({ card, note, drill }): SkillCardState => ({
    id: card.id, stepId: drill.step.id, language: drill.language, suspended: !!card.suspended, settled: isSettled(card), setAside: setAsideOf(note.tags),
    // Read only of a suspended card: one the deck has no words for can't start, so nothing waits for it.
    missing: card.suspended && drill.step.id.startsWith(GRAMMAR_STEP_PREFIX)
      && pointMissing(drill.language, (drill.step as GrammarStep).point, toCome(skillLanguageDeck(note.deck)), false) ? ['words'] : undefined,
  }));
  const state = new Map(states.map((s) => [s.id, s]));
  return new Set(early.filter((p) => neededPoints(state.get(p.card.id)!, states).length).map((p) => p.card.id));
}

/** Every card held for a lesson's sake: a grammar card started too early, and the cards waiting on a table past today's one. */
export function heldForLessons(cards: readonly Card[], notes: ReadonlyMap<string, Note>, state: TableState | undefined, now: Date, dayStartsAtHour: number): Set<string> {
  const early = heldForGrammar(cards, notes);
  if (!state) return early;
  return new Set([...early, ...heldForTables(cards, notes, state, now, dayStartsAtHour, early)]);
}

/**
 * The cards waiting for a conjugation table that stay out of today's reviews: one new table a day. With today's used
 * (practiced or put off), every waiting card; until then, all but those of one table, a review due before a new card.
 * The deck list and Review both hold these.
 */
export function heldForTables(cards: readonly Card[], notes: ReadonlyMap<string, Note>, state: TableState, now: Date, dayStartsAtHour: number, held: ReadonlySet<string> = new Set()): Set<string> {
  const tables = new Map<string, boolean>();
  const waiting: { card: Card; note: Note; key: string }[] = [];
  for (const card of cards) {
    const note = notes.get(card.noteId);
    const drill = note && drillOfTags(note.tags);
    if (!note || !drill || held.has(card.id) || !studiable([card]).length || isBuried(card, now, dayStartsAtHour)) continue;
    if (card.sched.state !== 0 && !isDue(card, now, dayStartsAtHour)) continue;
    const tense = tableTense(drill.step, drill.language);
    if (!tense || state.done.includes(tableKey(drill.language, tense))) continue;
    const deck = skillLanguageDeck(note.deck);
    const key = `${deck}|${tableKey(drill.language, tense)}`;
    let has = tables.get(key);
    if (has === undefined) tables.set(key, has = !!conjugationTable(notes.values(), cards, deck, drill.language, tense));
    if (has) waiting.push({ card, note, key: tableKey(drill.language, tense) });
  }
  if (!waiting.length) return new Set();
  let allowed: string | undefined;
  if (state.day !== studyDayKey(now, dayStartsAtHour)) {
    const first = [...waiting].sort((a, b) => Number(a.card.sched.state === 0) - Number(b.card.sched.state === 0)
      || (a.card.sched.state === 0 ? noteRank(a.note) - noteRank(b.note) : a.card.sched.due.localeCompare(b.card.sched.due))
      || a.card.id.localeCompare(b.card.id))[0];
    allowed = first.key;
  }
  return new Set(waiting.filter((w) => w.key !== allowed).map((w) => w.card.id));
}
