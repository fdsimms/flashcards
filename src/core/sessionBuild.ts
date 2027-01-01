import { boostFor } from './priority';
import { cramNewCards, type Cram } from './cram';
import { heldNowSteps } from './answerHolds';
import type { PracticeRecord } from './forms';
import { lookalikesSteps } from './keptIndex';
import { seenEvents } from './lookalikes';
import { studiedSubdecks } from './deckBadge';
import { cardHomeDeck, heldDue, inheritedSetting, queueInputSteps, treeQueue, untiered } from './deckTree';
import { quietHeldIds } from './quietMode';
import type { Queue, StudiedToday } from './queue';
import type { VacationPrefs } from './vacation';
import type { CatchUpLimit } from './catchUp';
import type { Card, CollectionSettings, DeckParams, DeckSettings, Note, NoteType, ReviewLogEntry } from './types';
import { drillRules } from '../tools/drillOrder';
import type { FirstWords } from '../tools/firstWords';
import { heldForLessonsSteps, type TableState } from '../tools/tableHolds';

/** Everything a review session's queue is built from. */
export interface SessionBuildInput {
  /** The deck being studied. */
  deck: string;
  /** Every card and note in the collection. */
  cards: Card[];
  notes: Map<string, Note>;
  now: Date;
  params: Map<string, DeckParams>;
  settings: Map<string, DeckSettings>;
  collection: CollectionSettings;
  studied: Map<string, StudiedToday>;
  /** The cards first answered today (`introducedTodayCards`). */
  startedToday: ReadonlySet<string>;
  crams: Cram[];
  vacation: VacationPrefs | undefined;
  /** Catching up (`resolveCatchUp`), or undefined. */
  catchUpLimit: CatchUpLimit | undefined;
  maintained: (deck: string) => boolean;
  /** Whether Quiet mode is on. */
  quiet: boolean;
  noteTypes: Map<string, NoteType>;
  /** The groups of forms practiced, or undefined where they couldn't be read: no lesson holds anything then. */
  tables: TableState | undefined;
  /** The last week's answers and the forms practice, which say the words seen lately (`seenEvents`). */
  recent: ReviewLogEntry[];
  practice: PracticeRecord[];
  /** The new words that come first, as settled when the session was loaded (`useFirstWords`). */
  firstWords: (notes: Map<string, Note>, cards: Card[]) => FirstWords;
}

export interface SessionBuild {
  /** The queue as the deck would open with (`treeQueue`), before `keepSessionOrder`. */
  queue: Queue;
  /** Every card left out of it for now. */
  held: ReadonlySet<string>;
  /** The groups cards teach today (`heldForLessons`). */
  picks: ReadonlySet<string>;
  /** Reviews a lookalike seen today holds until tomorrow, and the ones Quiet mode holds, for the done screen (`heldDue`). */
  heldToday: number;
  quietToday: number;
  /** Every card's home deck, for the language marked on each card: an answer moves no card to another deck. */
  subdecks: Set<string>;
}

/**
 * A session's queue built from every card, a part at a time (`inSlices`). Review runs it at once where the screen has
 * nothing to show without it, and in slices ahead of the cards a pass over the collection has just saved (`savedTaker`). `onHeld` is
 * called once the lookalikes and Quiet mode's cards are known, to time them.
 */
export function* sessionBuildSteps(a: SessionBuildInput, onHeld?: () => void): Generator<void, SessionBuild> {
  const { deck, cards, notes, now, settings } = a;
  const H = a.collection.dayStartsAtHour;
  const deckOf = new Map([...notes.values()].map((n) => [n.id, n.deck]));
  const index = yield* lookalikesSteps(notes.values());
  const events = seenEvents(a.recent, new Map(cards.map((c) => [c.id, c.noteId])), a.practice);
  yield;
  const lookalikes = yield* heldNowSteps(cards, { notes, deckOf, index, events, settings, now, dayStartsAtHour: H });
  yield;
  const quietIds = quietHeldIds(cards, notes, a.noteTypes, a.quiet);
  onHeld?.();
  // Held back for the queue: the lookalike hold, which the done screen counts apart, and Quiet mode's listening cards.
  const { held: lessonIds, picks } = yield* heldForLessonsSteps(cards, notes, a.tables, now, H);
  const held = quietIds.size || lessonIds.size ? new Set([...lookalikes, ...quietIds, ...lessonIds]) : lookalikes;
  yield;
  const words = a.firstWords(notes, cards);
  yield;
  const cramNew = cramNewCards({ crams: a.crams, notes: notes.values(), cards, introducedToday: a.startedToday, now, dayStartsAtHour: H });
  yield;
  const input = yield* queueInputSteps({
    notes: notes.values(), cards, params: a.params, studied: a.studied, startedToday: a.startedToday, gateFor: (d) => settings.get(d)?.gateCap, ownLimitsFor: (d) => settings.get(d),
    drills: drillRules(settings, a.params), collection: a.collection, now, held, vacation: a.vacation, catchUpLimit: a.catchUpLimit, maintained: a.maintained,
    boostFor: boostFor({ notes: notes.values(), settings, now, ...words }), cramNew, batchBySubdeck: inheritedSetting(deck, settings, 'batchBySubdeck'),
  });
  yield;
  const queue = treeQueue(deck, input);
  yield;
  return {
    queue, held, picks,
    heldToday: heldDue(deck, input.cardsByDeck, lookalikes, now, H),
    quietToday: quietIds.size ? heldDue(deck, input.cardsByDeck, quietIds, now, H) : 0,
    subdecks: studiedSubdecks(cards.map((c) => untiered(cardHomeDeck(c, deckOf.get(c.noteId) ?? ''))), deck),
  };
}
