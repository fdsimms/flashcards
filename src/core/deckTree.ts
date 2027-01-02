import { NEW_PER_DAY, REVIEWS_PER_DAY } from './config';
import { nextStudyDayStart, studyDayKey, studyDayNumber } from './day';
import { ankiToday, compareDeckNames, DEFAULT_ORDER, gatherNew, inFilteredOrder, isBehind, mix, REVIEW, sortNew, sortReviews, type SortContext } from './order';
import { aspectPartners, groupPartners } from './aspectPairs';
import type { CramNewCards } from './cram';
import { heldDrillCards, type DrillRules } from './drillLimit';
import { DRILLS_FIRST_PERCENT, newDrillCards, newSpellingCards, newWordsPart, RELEASED_FIRST_PERCENT, releasedReverseCards, SHARE_PHASE, shareOfDay, SKILL_WORDS_TAG, type Boosts } from './priority';
import { deckTotals, type DeckTotals } from './deckTotals';
import { isInProgress } from './progress';
import { isSkillsDeck, skillCardIds } from './skillTag';
import { dueMs, isBuried, isDue, isInterdayLearning, isLearning, isTodaysStep, splitSteps, studiable, type Queue, type StudiedToday } from './queue';
import { paramsForDeck } from './scheduler';
import { atOnce } from './slices';
import { catchUpQuotas, type CatchUpLimit } from './catchUp';
import { scaleLimits, vacationPlan, type VacationPlan, type VacationPrefs } from './vacation';
import type { BurySettings, Card, CollectionSettings, DeckParams, DeckSettings, Note, StudyOrder } from './types';
import { isAppFont, type AppFont } from './fonts';

/**
 * Decks as Anki nests them: "A::B::C" is C inside B inside A. Studying a deck studies its
 * subdecks too, within its limits and theirs (`treeQueue`): studying Polski, a card in
 * Polski::Odmiana counts against Odmiana's new-card limit and against Polski's.
 */

/** "A::B::C" -> ["A", "A::B", "A::B::C"]. */
export function deckLineage(deck: string): string[] {
  const parts = deck.split('::');
  return parts.map((_, i) => parts.slice(0, i + 1).join('::'));
}

/** One path part of a tier subdeck, as the MCP names them (`TIER_NAME` in server/mcp/franki_mcp/tiers.py; tests/tierDeckNames.test.ts checks they match). */
export const TIER_DECK_PART = /^Tier \d+$/;

/**
 * A frequency tier's subdeck ("Thai::Tier 1"): the MCP's tier_deck_by_frequency files a language's
 * notes into these, each on its own preset. The deck list shows the language as one deck, so a
 * path with a "Tier N" part below its top level is never listed. A top-level deck called "Tier 1"
 * is the user's own and stays; a subdeck the user made with exactly such a name is taken for a
 * tier, since nothing in Franki's own data says which subdecks the MCP made.
 */
export function isTierDeck(deck: string): boolean {
  return deck.split('::').slice(1).some((part) => TIER_DECK_PART.test(part));
}

/** The deck a tier subdeck is shown as ("Thai::Tier 2" is "Thai"); any other deck is itself. */
export function untiered(deck: string): string {
  const parts = deck.split('::');
  const at = parts.findIndex((part, i) => i >= 1 && TIER_DECK_PART.test(part));
  return at < 0 ? deck : parts.slice(0, at).join('::');
}

export function isInDeck(deck: string, root: string): boolean {
  return deck === root || deck.startsWith(`${root}::`);
}

export interface DeckNode {
  /** Full path, "A::B". */
  deck: string;
  /** Last segment, for display. */
  name: string;
  /** 0 for a top-level deck. */
  depth: number;
}

/**
 * Every deck in display order, parents before children, including parents that hold no cards of
 * their own ("👅 Languages" when every card is in a language's subdeck). `position` is the place
 * a deck was dragged to among its siblings (`DeckSettings.position`, `compareDecks`).
 */
export function deckTree(decks: Iterable<string>, position?: (deck: string) => number | undefined): DeckNode[] {
  const all = new Set<string>();
  for (const d of decks) for (const p of deckLineage(d)) all.add(p);
  return [...all].sort((a, b) => compareDecks(a, b, position)).map((deck) => {
    const parts = deck.split('::');
    return { deck, name: parts[parts.length - 1], depth: parts.length - 1 };
  });
}

/**
 * The order of two decks on the deck list, part by part from the top, so a subdeck sits under its
 * parent: at each level a deck given a place (`position`, its `DeckSettings.position`) comes
 * before one with none, and decks without one are in Anki's order, by name.
 */
export function compareDecks(a: string, b: string, position?: (deck: string) => number | undefined): number {
  const pa = a.split('::');
  const pb = b.split('::');
  for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
    if (pa[i] === pb[i]) continue;
    const x = position?.(pa.slice(0, i + 1).join('::'));
    const y = position?.(pb.slice(0, i + 1).join('::'));
    if (x !== undefined && y !== undefined && x !== y) return x - y;
    if (x !== undefined && y === undefined) return -1;
    if (x === undefined && y !== undefined) return 1;
    const c = pa[i].localeCompare(pb[i]);
    if (c !== 0) return c;
  }
  return pa.length - pb.length;
}

export interface DeckLimits {
  newPerDay: number;
  reviewsPerDay: number;
}

/**
 * A deck's limits for the study day `todayKey`: a today-only limit set for that day (Anki's
 * Custom Study), else its Anki settings, else the app's defaults (`NEW_PER_DAY`, `REVIEWS_PER_DAY`).
 */
export function deckLimits(params: DeckParams | undefined, defaults: DeckLimits, todayKey?: string): DeckLimits {
  const today = (l?: { limit: number; day: string }) => (l && todayKey && l.day === todayKey ? l.limit : undefined);
  return {
    newPerDay: today(params?.newLimitToday) ?? params?.newPerDay ?? defaults.newPerDay,
    reviewsPerDay: today(params?.reviewLimitToday) ?? params?.reviewsPerDay ?? defaults.reviewsPerDay,
  };
}

/** The deck a card belongs to (its own, else its note's), whose settings schedule it. */
export function cardHomeDeck(card: Card, noteDeck: string): string {
  return card.deck ?? noteDeck;
}

/** The deck a card is studied in: the Anki filtered deck it's in, else its home deck. */
export function cardDeck(card: Card, noteDeck: string): string {
  return card.filteredDeck ?? cardHomeDeck(card, noteDeck);
}

export interface TreeQueueInput {
  /** Every card that might be in the deck or under it, keyed by the deck it's studied in (`cardDeck`). */
  cardsByDeck: Map<string, Card[]>;
  /** A deck's limits today (`deckLimits`). */
  limitsFor: (deck: string) => DeckLimits;
  /** A deck's Anki settings: its display order, burying, and whether it's a filtered deck. */
  paramsFor?: (deck: string) => DeckParams | undefined;
  /** A card's home deck (`cardHomeDeck`), whose burying options it follows. Defaults to the deck it's studied in. */
  homeDeckOf?: (card: Card) => string;
  /** What each deck studied today, by its own cards only (not its subdecks'). */
  studiedByDeck: Map<string, StudiedToday>;
  /** Cards of skill notes (`skillCardIds`): outside every limit and the progress gate, and not counted by either. */
  skillCards: Set<string>;
  /** A deck's progress gate: the most cards in progress it and its subdecks may hold. Undefined: no gate. */
  gateFor?: (deck: string) => number | undefined;
  dayStartsAtHour: number;
  learnAheadMinutes?: number;
  /** Anki's day number (`ankiToday`), which seeds its shuffled orders. */
  ankiToday?: number;
  /** The collection's v3 options (`CollectionSettings`). */
  newCardsIgnoreReviewLimit?: boolean;
  applyAllParentLimits?: boolean;
  now?: Date;
  /**
   * Cards held back today because a lookalike was just seen (`heldCards`, lookalikes.ts). Only New
   * and Review cards are ever held; learning cards keep their steps.
   */
  held?: Set<string>;
  /** New cards that come first when `root` is studied: tagged ones, the skills' words and a course's (`boostFor`, priority.ts). */
  boostFor?: (root: string) => Boosts | undefined;
  /** A deck's own daily new card limit, not today's: its preset's, else its own from Deck options (`DeckRow.newPerDay`). */
  newPerDayFor?: (deck: string) => number;
  /** Decks in a language being maintained, which take no new cards (`queueInput`'s `maintained`): asked past a progress gate, which otherwise stands in for the daily limit. */
  noNew?: (deck: string) => boolean;
  /** Vacation mode, resolved (`vacationPlan`): paused shows nothing, likeliest first overrides the review order. The limits are scaled in `queueInput`. */
  vacation?: VacationPlan;
  /**
   * While a review from an earlier study day waits, reviews come likeliest-remembered first (`isBehind`).
   * Franki's own, set by `queueInput`; without it the review order is the preset's, as Anki builds it.
   */
  catchUp?: boolean;
  /** Reviews that catching up leaves waiting today (`catchUpQuotas`), for Today's card. */
  catchUpWaiting?: number;
  /**
   * Study each subdeck of the opened deck in one stretch (a language at a time in a Languages deck).
   * Franki's own: without it the mix is Anki's, which interleaves subdecks (the queue vectors).
   */
  batchBySubdeck?: boolean;
  /**
   * Each aspect-pair verb's partner note (`aspectPartners`, set by `queueInput`): a new card whose partner's
   * card of the same kind is also new brings it in beside it, so a pair starts the same day. Without it,
   * nothing is paired.
   */
  partnerOf?: Map<string, string>;
  /**
   * New reverse and listening cards of words already started (`releasedReverseCards`, set by `queueInput`): gathered
   * ahead of other new cards, up to `RELEASED_FIRST_PERCENT` of the day's new cards, and the rest of them after every other
   * new card. Without it, nothing comes first.
   */
  releasedFirst?: Set<string>;
  /**
   * New drill cards (`newDrillCards`, set by `queueInput`): gathered ahead of the boost and every other new card but a
   * cram's, up to `DRILLS_FIRST_PERCENT` of the day's new cards. Without it, they wait in line with the rest.
   */
  drillsFirst?: Set<string>;
  /** New spelling cards: gathered with the drill cards but outside their share, since only a few are ever added a day. */
  spellingFirst?: Set<string>;
  /**
   * The cards first answered today (`introducedTodayCards`), which each group's share counts: the queue is built again
   * each time Review opens, and a share worked out from the room then left let short sittings start nothing but drills.
   */
  startedToday?: ReadonlySet<string>;
  /** Notes of the words the skills' drills are said with (`SKILL_WORDS_TAG`, set by `queueInput`), which `DeckRow.unstarted` leaves out. */
  skillWords?: Set<string>;
  /**
   * A running cram's new words (`cramNewCards`, set by `queueInput`): `first` are gathered ahead of every other
   * new card and over the daily limit; `introduced` (the cram's cards started today) are left out of the new
   * cards a deck counts as studied, so they're on top of the limit rather than using it up. Not under a progress gate.
   */
  cramNew?: CramNewCards;
}

function sumStudied(root: string, studied: Map<string, StudiedToday>): StudiedToday {
  let introduced = 0;
  let reviewed = 0;
  for (const [deck, s] of studied) {
    if (!isInDeck(deck, root)) continue;
    introduced += s.introduced;
    reviewed += s.reviewed;
  }
  return { introduced, reviewed };
}

/** Cards still in progress in the deck and its subdecks: what a progress gate counts. */
export function inProgressCount(root: string, cardsByDeck: Map<string, Card[]>, skillCards: Set<string>): number {
  let n = 0;
  for (const [deck, cards] of cardsByDeck) {
    if (!isInDeck(deck, root)) continue;
    for (const c of studiable(cards)) if (isInProgress(c) && !skillCards.has(c.id)) n++;
  }
  return n;
}

/**
 * How many new cards a gated deck lets in now: its cap less what's in progress under it, and never
 * more than its own daily new limit has room for, so turning a gate on doesn't let in the whole
 * cap in one day.
 */
function gateBudget(deck: string, input: TreeQueueInput): number | undefined {
  const cap = input.gateFor?.(deck);
  if (cap === undefined) return undefined;
  const daily = input.limitsFor(deck).newPerDay - sumStudied(deck, input.studiedByDeck).introduced;
  return Math.max(0, Math.min(cap - inProgressCount(deck, input.cardsByDeck, input.skillCards), daily));
}

interface LimitNode { review: number; new: number; capNewToReview: boolean }

/**
 * What studying `root` shows, in the order it comes up, as Anki's v3 scheduler builds it
 * (rslib scheduler/queue/builder):
 *
 * - **Limits form a tree** rooted at `root`, or at its top-level deck when the collection's
 *   "apply all parent limits" is on. Each deck's room is its limit less what it and its subdecks
 *   studied today; unless "new cards ignore review limit" is on, new cards studied today also use
 *   up review room, and new room never exceeds review room. A subdeck never has more room than
 *   its parent. A card is taken only while every deck from its own up to the root has room, and
 *   taking it uses room in each. A filtered deck has no limits.
 * - **Gathering order:** learning cards on steps within the day (never limited), then day-long
 *   learning cards and reviews (in the root's review order, using review room, day-long learning
 *   first), then new cards (by the root's gather and sort order). A card whose sibling was
 *   gathered first is held back when that sibling's preset buries its kind.
 * - **Presentation:** learning cards due now, then reviews mixed with day-long learning and new
 *   cards (by the root's mix options, one subdeck at a time, in name order), then learning cards
 *   due within the learn-ahead limit.
 *
 * A progress gate (Franki's own) limits new cards on the gated deck to the smaller of its room
 * and the deck's own daily new limit; the daily new limits of the decks under it don't apply. A
 * gate on a deck above `root` still holds when a subdeck is opened. The deck list's counts and the
 * review screen both come from this.
 */
export function treeQueue(root: string, input: TreeQueueInput): Queue {
  const now = input.now ?? new Date();
  const h = input.dayStartsAtHour;
  const cap = !input.newCardsIgnoreReviewLimit;
  const paramsFor = input.paramsFor ?? (() => undefined);
  if (input.vacation?.paused) return { due: [], fresh: [], order: [], main: [] };

  // ---- the limit tree ----
  // The cram's cards started today, by the deck each is studied in, for the decks they count against.
  const cramStartedBy = new Map<string, number>();
  if (input.cramNew?.introduced.size) {
    for (const [deck, cards] of input.cardsByDeck) {
      const n = cards.filter((c) => input.cramNew!.introduced.has(c.id)).length;
      if (n) cramStartedBy.set(deck, n);
    }
  }
  const cramStarted = (d: string) => { let n = 0; for (const [deck, k] of cramStartedBy) if (isInDeck(deck, d)) n += k; return n; };
  const top = input.applyAllParentLimits ? deckLineage(root)[0] : root;
  const active = [...input.cardsByDeck.keys()].filter((d) => isInDeck(d, root));
  const nodeDecks = new Set<string>();
  for (const d of [root, ...active]) for (const l of deckLineage(d)) if (isInDeck(l, top)) nodeDecks.add(l);
  const gatedAt = (d: string) => deckLineage(d).some((l) => input.gateFor?.(l) !== undefined);
  const nodes = new Map<string, LimitNode>();
  for (const d of [...nodeDecks].sort((a, b) => a.split('::').length - b.split('::').length)) {
    let node: LimitNode;
    if (paramsFor(d)?.filtered) {
      node = { review: 9999, new: 9999, capNewToReview: false };
    } else {
      const limits = input.limitsFor(d);
      const done = sumStudied(d, input.studiedByDeck);
      // A cram's words started today are on top of the limit (`cramNew`), so they don't count as used.
      const introduced = Math.max(0, done.introduced - cramStarted(d));
      let review = limits.reviewsPerDay - done.reviewed;
      let fresh = limits.newPerDay - introduced;
      // Under a progress gate, the gate (on the gated deck, within its own daily limit) or nothing (below it) replaces the daily new limit.
      if (gatedAt(d)) fresh = gateBudget(d, input) ?? Number.POSITIVE_INFINITY;
      if (input.noNew?.(d)) fresh = 0;
      if (cap) {
        review -= introduced;
        fresh = Math.min(fresh, review);
      }
      node = { review: Math.max(0, review), new: Math.max(0, fresh), capNewToReview: cap };
    }
    const parent = d === top ? undefined : nodes.get(deckLineage(d).at(-2)!);
    if (parent) node = { ...node, review: Math.min(node.review, parent.review), new: Math.min(node.new, parent.new) };
    nodes.set(d, node);
  }
  // A gate above the root still applies when the root's parents' limits don't.
  const gatesAbove = deckLineage(root).slice(0, -1).filter((d) => !nodes.has(d)).map((d) => gateBudget(d, input)).filter((b): b is number => b !== undefined);
  if (gatesAbove.length) nodes.get(root)!.new = Math.min(nodes.get(root)!.new, ...gatesAbove);
  // Asked two or three times for each card gathered, so each deck's path is worked out once.
  const paths = new Map<string, string[]>();
  const pathOf = (deck: string) => {
    let path = paths.get(deck);
    if (!path) paths.set(deck, path = deckLineage(deck).filter((d) => nodes.has(d)).reverse());
    return path;
  };
  const deckOfCard = new Map<string, string>();
  for (const d of active) for (const c of input.cardsByDeck.get(d)!) deckOfCard.set(c.id, d);
  /** Whether every deck on the card's path still has room for it. */
  const hasRoom = (card: Card, kind: 'review' | 'new'): boolean =>
    pathOf(deckOfCard.get(card.id)!).every((d) => nodes.get(d)![kind] > 0);
  /** Gives back the room `admit` took, for a card a pair's partner replaces. */
  const release = (card: Card, kind: 'review' | 'new'): void => {
    for (const d of pathOf(deckOfCard.get(card.id)!)) nodes.get(d)![kind]++;
  };
  const admit = (card: Card, kind: 'review' | 'new'): boolean => {
    const path = pathOf(deckOfCard.get(card.id)!);
    if (!hasRoom(card, kind)) return false;
    for (const d of path) {
      const n = nodes.get(d)!;
      n[kind]--;
      if (kind === 'review' && n.capNewToReview) n.new = Math.min(n.new, n.review);
    }
    return true;
  };

  // ---- gathering ----
  const rootFiltered = paramsFor(root)?.filtered;
  // A filtered deck keeps its own order: Anki builds it with no sort, by its cards' places in it.
  const ownOrder: StudyOrder = rootFiltered ? { ...DEFAULT_ORDER, newSortOrder: 1 } : paramsFor(root)?.order ?? DEFAULT_ORDER;
  const homeDeckOf = input.homeDeckOf ?? ((c: Card) => deckOfCard.get(c.id)!);
  const ctx: SortContext = {
    now, dayStartsAtHour: h, ankiToday: input.ankiToday, deckOf: (c) => deckOfCard.get(c.id)!, noteOf: (c) => c.noteId,
    weightsOf: (c) => paramsFor(homeDeckOf(c))?.weights ?? [],
    retentionOf: (c) => paramsFor(homeDeckOf(c))?.desiredRetention,
  };
  const all = active.flatMap((d) => studiable(input.cardsByDeck.get(d)!)).filter((c) => !isBuried(c, now, h) && !input.held?.has(c.id));
  // During a vacation, and while a review from an earlier study day still waits (`isBehind`), the reviews
  // likeliest to be remembered come first, but never over a filtered deck's own place order: what can't be
  // reached today is then what was already slipping, not what would have been kept.
  const order: StudyOrder = rootFiltered ? ownOrder
    : input.vacation?.likeliestFirst || (input.catchUp && isBehind(all, now, h)) ? { ...ownOrder, reviewOrder: REVIEW.retrievabilityDescending }
    : ownOrder;
  const nextDay = nextStudyDayStart(now, h).getTime();
  // Siblings: a card is held back when one gathered before it has a preset burying its kind.
  const buryFlags = new Map<string, BurySettings>();
  const heldBack = (c: Card, kind: keyof BurySettings | null): boolean => {
    const prev = buryFlags.get(c.noteId);
    const own = paramsFor(homeDeckOf(c))?.bury;
    if (own) buryFlags.set(c.noteId, { new: !!prev?.new || own.new, reviews: !!prev?.reviews || own.reviews, interdayLearning: !!prev?.interdayLearning || own.interdayLearning });
    return kind !== null && !!prev?.[kind];
  };
  // A card being previewed in a filtered deck (Anki's queue 4) comes back like a learning step, when its preview time comes.
  const previewing = all.filter((c) => c.previewDue);
  const rest = all.filter((c) => !c.previewDue);
  // A deck that only previews holds every card as a review, as Anki makes them when it fills one.
  const previewDeck = rootFiltered && !rootFiltered.reschedule;
  const intraday = [...previewing, ...(previewDeck ? [] : rest.filter(isLearning))].filter((c) => isTodaysStep(c, now, h, nextDay));
  for (const c of intraday) heldBack(c, null);
  // A skill card's review is taken whatever room is left, and uses none (`isSkillNote`); a new one shares the words' new
  // room like any new card. Either buries its siblings as any card does.
  const skill = (c: Card) => input.skillCards.has(c.id);
  const gatherDue = (cards: Card[], kind: keyof BurySettings) =>
    // Room first, as Anki checks the limit before a card is gathered: one the limits leave out buries nothing.
    sortReviews(cards, order.reviewOrder, ctx).filter((c) => skill(c) ? !heldBack(c, kind) : hasRoom(c, 'review') && !heldBack(c, kind) && admit(c, 'review'));
  // A review in a filtered deck is due whatever its own due date: its due there is its place in the deck.
  const reviewDue = (c: Card) => c.sched.state === 2 && (inFilteredOrder(c) || isDue(c, now, h, nextDay));
  const interday = previewDeck ? [] : gatherDue(rest.filter((c) => isInterdayLearning(c, h) && dueMs(c) < nextDay), 'interdayLearning');
  const reviews = gatherDue(previewDeck ? rest : rest.filter(reviewDue), 'reviews');
  const newCards = rest.filter((c) => c.sched.state === 0);
  const gatherFresh = (cards: Card[], limit = Number.POSITIVE_INFINITY) => {
    let n = 0;
    return sortNew(
      gatherNew(cards, order.newGatherPriority, ctx, (c) => n < limit && hasRoom(c, 'new') && !heldBack(c, 'new') && admit(c, 'new') && ++n > 0,
        // The root is on every card's path, so with its room spent no card has room, and none is asked about further.
        () => n >= limit || nodes.get(root)!.new <= 0),
      order.newSortOrder, ctx,
    );
  };
  // Tagged cards first: gathered ahead of the rest, up to a share of the day's new cards,
  // so they use the same limits and a boosted card that doesn't fit waits in line like any other.
  // A running cram's new words come before all of those, over the limit, so they're known by its day (`cramNewCards`).
  // They take no room (their answers are taken back out of the count above), still bury their siblings as any card does,
  // and stay out from under a progress gate, which refuses extra new cards.
  const cramPicked = previewDeck || rootFiltered || !input.cramNew?.first.size ? []
    : newCards.filter((c) => input.cramNew!.first.has(c.id) && !gatedAt(deckOfCard.get(c.id)!) && !heldBack(c, 'new'));
  const cramNew = sortNew(cramPicked, order.newSortOrder, ctx);
  const cramIds = new Set(cramNew.map((c) => c.id));
  // The day's new cards: the room left and what was started today, a cram's words apart. Each group below gets its share of
  // them (`shareOfDay`), less the cards of its own already started, each counted in the first group it is in.
  const startedLeft = new Set(input.startedToday?.size
    ? active.flatMap((d) => input.cardsByDeck.get(d)!).filter((c) => input.startedToday!.has(c.id) && !input.cramNew?.introduced.has(c.id)) : []);
  const newToday = nodes.get(root)!.new + startedLeft.size;
  const dayNumber = studyDayNumber(now, h);
  const takeStarted = (mine: (c: Card) => boolean): number => {
    let n = 0;
    for (const c of startedLeft) if (mine(c)) { startedLeft.delete(c); n++; }
    return n;
  };
  const shareLeft = (percent: number, phase: number, mine: (c: Card) => boolean): number =>
    Math.max(0, shareOfDay(percent, newToday, dayNumber, phase) - takeStarted(mine));
  // The second card of a word already started. A skill's words' own are shared out with every other word's, not with new words.
  const isSecond = (c: Card) => !!input.releasedFirst?.has(c.id);
  const boost = previewDeck ? undefined : input.boostFor?.(root);
  const inDay = (mine: (c: Card) => boolean) => newCards.filter((c) => !cramIds.has(c.id) && mine(c)).length + [...startedLeft].filter(mine).length;
  const wordsPart = boost?.skill ? newWordsPart({
    total: newToday, drills: inDay((c) => !!input.drillsFirst?.has(c.id)), seconds: inDay(isSecond), course: inDay((c) => !!boost.course?.has(c.noteId)),
  }) : 1;
  // Then the drill cards released and not started, up to their share: ahead of the boost, since a course's words may take all of it.
  const drills = previewDeck || rootFiltered ? [] : newCards.filter((c) => input.drillsFirst?.has(c.id) && !cramIds.has(c.id));
  const drillShare = shareLeft(DRILLS_FIRST_PERCENT, SHARE_PHASE.drills, (c) => !!input.drillsFirst?.has(c.id));
  const drillNew = drills.length ? gatherFresh(drills, drillShare) : [];
  const drillIds = new Set(drillNew.map((c) => c.id));
  // Tagged cards, the skills' words and the course's, in that order, each group up to its own share. The skills' words
  // leave the course one card of a day that has two or more: a day tagged cards take most of would otherwise have none.
  const boostedNew: Card[] = [];
  const boostedIds = new Set<string>();
  const inGroup = (ids: ReadonlySet<string> | undefined) =>
    ids?.size ? newCards.filter((c) => ids.has(c.noteId) && !cramIds.has(c.id) && !drillIds.has(c.id) && !boostedIds.has(c.id)) : [];
  const takeGroup = (cards: Card[], limit?: number) => {
    for (const c of gatherFresh(cards, limit)) { boostedNew.push(c); boostedIds.add(c.id); }
  };
  if (boost?.tagged) takeGroup(inGroup(boost.tagged.noteIds), shareLeft(boost.tagged.percent, SHARE_PHASE.tagged, (c) => boost.tagged!.noteIds.has(c.noteId)));
  const skillShare = boost?.skill ? shareLeft(boost.skill.percent * wordsPart, SHARE_PHASE.skill, (c) => boost.skill!.noteIds.has(c.noteId) && !isSecond(c)) : 0;
  const courseStarted = boost?.course ? takeStarted((c) => boost.course!.has(c.noteId)) : 0;
  if (boost?.skill) {
    const forCourse = newToday > 1 && !courseStarted && inGroup(boost.course).length ? 1 : 0;
    takeGroup(inGroup(boost.skill.noteIds).filter((c) => !isSecond(c)), Math.max(0, Math.min(nodes.get(root)!.new - forCourse, skillShare)));
  }
  if (boost?.course) takeGroup(inGroup(boost.course));
  // Then the reverse and listening cards of words already started (`releasedReverseCards`), up to their share of the
  // room, so they don't wait behind every new word in the next tier or deck while the daily limit is small.
  const released = previewDeck || rootFiltered ? [] : newCards.filter((c) => isSecond(c) && !boostedIds.has(c.id) && !cramIds.has(c.id) && !drillIds.has(c.id));
  const releasedShare = shareLeft(RELEASED_FIRST_PERCENT, SHARE_PHASE.released, isSecond);
  const releasedNew = released.length ? gatherFresh(released, releasedShare) : [];
  const spelling = previewDeck || rootFiltered ? [] : newCards.filter((c) => input.spellingFirst?.has(c.id) && !cramIds.has(c.id) && !drillIds.has(c.id));
  const spellingNew = spelling.length ? gatherFresh(spelling) : [];
  for (const c of spellingNew) drillIds.add(c.id);
  const firstNew = [...cramNew, ...spellingNew, ...drillNew, ...boostedNew, ...releasedNew];
  const firstIds = new Set(firstNew.map((c) => c.id));
  // The released cards past their share come after every other new card, or in gather order (a word's cards sit side by
  // side) a backlog of them took the rest of the day too, and no new word came for weeks. So do the skills' own words past
  // theirs, just ahead of them: gathered by deck, their subdeck comes before a language's tiers.
  const restNew = previewDeck ? [] : newCards.filter((c) => !firstIds.has(c.id));
  const waitsFor = (c: Card) => (rootFiltered ? 0 : isSecond(c) ? 2 : boost?.skill?.capped.has(c.noteId) ? 1 : 0);
  const gatheredNew = [...firstNew, ...[0, 1, 2].flatMap((turn) => gatherFresh(restNew.filter((c) => waitsFor(c) === turn)))];
  // Aspect pairs start together: a new card's partner (the same kind, also new, not left out by a hold or a bury) joins it.
  // The partner takes a free place if the limits leave one, else the place of the lowest-priority card that isn't half
  // of a pair, and only when every card gathered is half of a pair does it go one over the daily limit (the owner's
  // choice, 2026-11-25), so a pair never starts a day apart.
  const partnerOf = input.partnerOf;
  let gathered = [...gatheredNew];
  if (partnerOf?.size) {
    const inFresh = new Set(gathered.map((c) => c.id));
    const pairedNow = (c: Card) => { const pn = partnerOf.get(c.noteId); return !!pn && gathered.some((g) => g.noteId === pn && g.kind === c.kind); };
    for (const c of [...gathered]) {
      const pn = partnerOf.get(c.noteId);
      const other = pn ? newCards.find((x) => x.noteId === pn && x.kind === c.kind) : undefined;
      if (!other || inFresh.has(other.id) || !inFresh.has(c.id) || heldBack(other, 'new')) continue;
      let victim: Card | undefined;
      if (!hasRoom(other, 'new')) {
        victim = [...gathered].reverse().find((g) => g.id !== c.id && !pairedNow(g) && !firstIds.has(g.id));
        if (victim) {
          release(victim, 'new');
          // Still no room on the partner's own decks: keep the victim and go over instead.
          if (!hasRoom(other, 'new')) { admit(victim, 'new'); victim = undefined; }
        }
      }
      admit(other, 'new');
      inFresh.add(other.id);
      if (victim) { inFresh.delete(victim.id); gathered = gathered.filter((g) => g.id !== victim!.id); }
      gathered.push(other);
    }
  }
  // A partner joins the sort, but the boosted cards stay first: re-sorting all of them would undo the boost's order.
  const fresh = partnerOf?.size
    ? groupPartners([...gathered.filter((c) => firstIds.has(c.id)), ...sortNew(gathered.filter((c) => !firstIds.has(c.id)), order.newSortOrder, ctx)], partnerOf)
    : gathered;

  // ---- presentation ----
  const steps = splitSteps(intraday, now, input.learnAheadMinutes ?? 0);
  // With `batchBySubdeck`, each subdeck of the root (a language, in a Languages deck) is studied in one stretch, in name order,
  // with its own reviews, day-long learning and new cards mixed. Learning steps due now and within the
  // learn-ahead limit stay outside the stretch, so a missed card returns whatever the language.
  const branchOf = (c: Card) => { const d = deckOfCard.get(c.id)!; return d === root ? '' : d.slice(root.length + 2).split('::')[0]; };
  const branches = [...new Set([...reviews, ...interday, ...fresh].map(branchOf))].sort(compareDeckNames);
  const inBranch = (cards: Card[], b: string) => (branches.length > 1 ? cards.filter((c) => branchOf(c) === b) : cards);
  const main = rootFiltered || !input.batchBySubdeck ? mix(mix(reviews, interday, order.interdayLearningMix), fresh, order.newMix)
    : branches.flatMap((b) => mix(mix(inBranch(reviews, b), inBranch(interday, b), order.interdayLearningMix), inBranch(fresh, b), order.newMix));
  // The mix spreads new cards among the reviews, which would part a pair: put a partner back beside its card.
  const pairedMain = partnerOf?.size ? groupPartners(main, partnerOf, new Set(fresh.map((c) => c.id))) : main;
  return {
    due: [...steps.now, ...interday, ...reviews, ...steps.ahead],
    fresh,
    order: [...steps.now, ...pairedMain, ...steps.ahead],
    main: pairedMain,
    later: steps.later,
  };
}

/** A deck's ordinary daily review limit: its Anki settings', else its own from Deck options, else the default. Today-only limits and a vacation are left out. */
export function reviewLimitOf(deck: string, params: Map<string, DeckParams>, own: Partial<DeckLimits> | undefined): number {
  return paramsForDeck(deck, params)?.reviewsPerDay ?? ownDefaults(own).reviewsPerDay;
}

/** Its ordinary daily new card limit, read the same way. */
export function newLimitOf(deck: string, params: Map<string, DeckParams>, own: Partial<DeckLimits> | undefined): number {
  return paramsForDeck(deck, params)?.newPerDay ?? ownDefaults(own).newPerDay;
}

/**
 * The input to `treeQueue` and `deckRows` from what the screens load: every card in the deck it's
 * studied in, each deck's limits for today and Anki settings, and the collection's settings. The
 * deck list and the review screen both build it here, so a deck never shows one count on the list
 * and another when opened.
 */
/** The app's limits, with a deck's own from Deck options over them. */
function ownDefaults(own: Partial<DeckLimits> | undefined): DeckLimits {
  return { newPerDay: own?.newPerDay ?? NEW_PER_DAY, reviewsPerDay: own?.reviewsPerDay ?? REVIEWS_PER_DAY };
}

export const queueInput = (a: QueueInputs): TreeQueueInput => atOnce(queueInputSteps(a));

/** What `queueInput` is given. */
export interface QueueInputs {
  notes: Iterable<Note>;
  cards: Card[];
  params: Map<string, DeckParams>;
  studied: Map<string, StudiedToday>;
  /** The cards first answered today (`introducedTodayCards`). Required, so every caller decides: without them a session opened again gives each group its share a second time. */
  startedToday: ReadonlySet<string>;
  gateFor?: (deck: string) => number | undefined;
  collection: CollectionSettings;
  now: Date;
  /** Lookalikes held back (`heldCards`), and Quiet mode's listening cards when it's on. */
  held?: Set<string>;
  /**
   * A deck's own limits from Deck options, for a deck with no Anki preset to take them from
   * (`DeckSettings.newPerDay` / `reviewsPerDay`). Required, so every caller decides.
   */
  ownLimitsFor: (deck: string) => Partial<DeckLimits> | undefined;
  /** How many drill cards a language deck starts a day, and which first (`drillRules`). Required, so every caller decides. */
  drills: DrillRules;
  /** Tagged cards, the skills' words and a course's first (`boostFor`). */
  boostFor?: (root: string) => Boosts | undefined;
  /**
   * Whether a deck is in a language being maintained (`maintainedDecks`, src/core/maintaining.ts), which takes no new
   * cards. Required, so every caller decides.
   */
  maintained: (deck: string) => boolean;
  /** Vacation mode's setting (`VacationPrefs`), resolved here so the deck list and the review screen both apply it. */
  vacation?: VacationPrefs;
  /**
   * A running cram's new words (`cramNewCards`), or undefined where there is no cram to account for (a forecast).
   * Required, so every caller decides: one that leaves it out offers a deck's new cards in a different order and
   * count than the review screen's.
   */
  cramNew: CramNewCards | undefined;
  /**
   * Catching up (`resolveCatchUp`, catchUp.ts): no new cards, and each deck's share of the day's reviews. Required,
   * so every caller decides: one that leaves it out offers more than the review screen does.
   */
  catchUpLimit: CatchUpLimit | undefined;
  /** Study each subdeck in one stretch (`DeckSettings.batchBySubdeck`, read for the deck being opened). */
  batchBySubdeck?: boolean;
}

/** `queueInput` a part at a time (`inSlices`): each goes through every note or card. */
export function* queueInputSteps(a: QueueInputs): Generator<void, TreeQueueInput> {
  // Read once: `notes` may be a one-shot iterator (Review passes a Map's `values()`), and several
  // reads below each go through it, so every one after the first found no notes.
  const notes = [...a.notes];
  const deckOfNote = new Map(notes.map((n) => [n.id, n.deck]));
  const todayKey = studyDayKey(a.now, a.collection.dayStartsAtHour);
  const vacation = vacationPlan(a.vacation, a.now, a.collection.dayStartsAtHour);
  // More new cards asked for today (Custom Study) on the deck or one it's in is the learner's own ask, so it stands, as in a vacation.
  const askedToday = (d: string) => deckLineage(d).some((l) => a.params.get(l)?.newLimitToday?.day === todayKey);
  const noNew = (d: string) => (a.maintained(d) || !!a.catchUpLimit) && !askedToday(d);
  const overDrills = heldDrillCards({ cards: a.cards, notes, startedToday: a.startedToday, held: a.held, rules: a.drills, now: a.now, dayStartsAtHour: a.collection.dayStartsAtHour });
  yield;
  const cardsByDeck = groupByDeck(a.cards, deckOfNote);
  yield;
  const skillCards = skillCardIds(notes, a.cards);
  yield;
  const partnerOf = aspectPartners(notes);
  yield;
  const releasedFirst = releasedReverseCards(a.cards, notes, a.startedToday);
  yield;
  const drillsFirst = newDrillCards(a.cards, notes, a.startedToday);
  yield;
  const spellingFirst = newSpellingCards(a.cards, notes);
  const held = overDrills.size ? new Set([...(a.held ?? []), ...overDrills]) : a.held;
  const quotas = a.catchUpLimit && catchUpQuotas({
    limit: a.catchUpLimit, cardsByDeck, studied: a.studied, skill: skillCards, held, now: a.now, dayStartsAtHour: a.collection.dayStartsAtHour,
  });
  return {
    noNew,
    cardsByDeck,
    skillCards,
    limitsFor: (d) => {
      const p = paramsForDeck(d, a.params);
      const limits = deckLimits(p, ownDefaults(a.ownLimitsFor(d)), todayKey);
      const scaled = scaleLimits(limits, vacation, { new: p?.newLimitToday?.day === todayKey, review: p?.reviewLimitToday?.day === todayKey });
      // A review limit set for today (Custom Study) is the user's own ask, so it stands.
      const caught = quotas && p?.reviewLimitToday?.day !== todayKey ? { ...scaled, reviewsPerDay: Math.min(scaled.reviewsPerDay, quotas.quotaFor(d)) } : scaled;
      return noNew(d) ? { ...caught, newPerDay: 0 } : caught;
    },
    paramsFor: (d) => paramsForDeck(d, a.params),
    newPerDayFor: (d) => (a.maintained(d) ? 0 : newLimitOf(d, a.params, a.ownLimitsFor(d))),
    homeDeckOf: (c) => cardHomeDeck(c, deckOfNote.get(c.noteId) ?? 'Imported'),
    studiedByDeck: a.studied,
    catchUp: true,
    catchUpWaiting: quotas?.waiting,
    gateFor: a.gateFor,
    dayStartsAtHour: a.collection.dayStartsAtHour,
    learnAheadMinutes: a.collection.learnAheadMinutes,
    newCardsIgnoreReviewLimit: a.collection.newCardsIgnoreReviewLimit,
    applyAllParentLimits: a.collection.applyAllParentLimits,
    ankiToday: ankiToday(a.now, a.collection.dayStartsAtHour, a.collection.collectionCreated, a.collection.creationOffset),
    now: a.now,
    held,
    boostFor: a.boostFor,
    vacation,
    batchBySubdeck: a.batchBySubdeck,
    partnerOf,
    releasedFirst,
    drillsFirst,
    spellingFirst,
    startedToday: a.startedToday,
    skillWords: new Set(notes.filter((n) => n.tags.includes(SKILL_WORDS_TAG)).map((n) => n.id)),
    cramNew: a.cramNew,
  };
}

export interface DeckRow extends DeckNode {
  due: number;
  fresh: number;
  /** Cards that can be studied in the deck and its subdecks. */
  total: number;
  /**
   * New cards in the deck and its subdecks that can come up: never studied, not suspended and not held back (`held`), a
   * skill's cards left out. All of them, not just today's. Counted with the reverse cards still waiting for their word,
   * a deck with nothing left to start said it had weeks of new cards, and Add new words wasn't offered.
   */
  unstudied: number;
  /**
   * Words nothing has been started of, with a new card that can come up: `unstudied` counts cards, most of which can be
   * the reverse and listening cards of words already met. The skills' own words (numbers, days, months) aren't counted:
   * they come at their own share for weeks, so a deck with nothing else left still looked well stocked. Missing from a
   * row kept from before it was counted.
   */
  unstarted?: number;
  /** How many of today's new cards (`fresh`) are the words the language's course wants next (`Boosts.course`). */
  fromCourse?: number;
  /** Every card in the deck and its subdecks, suspended or buried too: 0 is a deck with nothing in it yet. Missing from a row kept from before it was counted. */
  cards?: number;
  /** The deck's and its subdecks' cards and notes by state (`deckTotals`). Missing from a row kept from before it was counted. */
  totals?: DeckTotals;
  /** For a gated deck: cards in progress under it, and its cap. */
  gate?: { inProgress: number; cap: number };
  /** An Anki filtered deck: its menu rebuilds and empties it, and its options are its searches. */
  filtered?: boolean;
  /**
   * The most new cards a day the deck can start (`newCardsADay`): its own limit from its preset (or the app's default),
   * or less where its subdecks allow less. Not today's: no Custom Study limit for today and no vacation scaling. With
   * `unstudied`, how many days of new cards it has left (src/reader/newWords.ts). Missing from a row kept from before it
   * was counted.
   */
  newPerDay?: number;
}

/**
 * The rows the deck list shows: a collapsed deck's subdecks hidden (at every depth), and each row
 * saying whether it has subdecks to show or hide. `rows` are in tree order, parents first.
 */
export function shownDeckRows<R extends DeckNode>(rows: R[], collapsed: Set<string>): (R & { hasSubdecks: boolean; collapsed: boolean })[] {
  const out: (R & { hasSubdecks: boolean; collapsed: boolean })[] = [];
  rows.forEach((row, i) => {
    const hidden = [...collapsed].some((c) => c !== row.deck && isInDeck(row.deck, c));
    if (hidden) return;
    const next = rows[i + 1];
    const hasSubdecks = !!next && next.deck !== row.deck && isInDeck(next.deck, row.deck);
    out.push({ ...row, hasSubdecks, collapsed: hasSubdecks && collapsed.has(row.deck) });
  });
  return out;
}

/**
 * Whether two shown rows would draw the same. `shownDeckRows` makes a new object for every row on
 * each collapse or expand, so a row compares field by field (the counts, totals and gate keep their
 * identity until the decks are loaded again) and the rows the tap didn't touch aren't redrawn.
 */
export function sameShownRow<R extends object>(a: R, b: R): boolean {
  if (a === b) return true;
  const keys = Object.keys(a) as (keyof R)[];
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((k) => a[k] === b[k]);
}

/**
 * The Today tab's decks: the deck list's rows trimmed to the decks with something due or new
 * today. A deck stays when it or a deck inside it has cards today, so a subdeck is never shown
 * without the decks above it, and a deck whose subdecks all have nothing loses its show/hide
 * button. Collapsed decks hide their subdecks here as on the deck list. A skills subdeck
 * (`isSkillsDeck`) is never listed: its cards are practice offered inside the language deck, so it
 * neither keeps a deck on the list nor shows under one.
 */
export function todayDeckRows<R extends DeckNode & { due: number; fresh: number }>(rows: R[], collapsed: Set<string>) {
  const busy = rows.filter((r) => r.due + r.fresh > 0 && !isSkillsDeck(r.deck));
  return shownDeckRows(rows.filter((r) => !isSkillsDeck(r.deck) && busy.some((b) => isInDeck(b.deck, r.deck))), collapsed);
}

/**
 * The deck to open after finishing `deck`: the next one down the deck list (as shown, so a
 * collapsed deck's subdecks are skipped) that has something to study. A deck's own subdecks are
 * already part of studying it, so the search starts after them. Undefined when nothing is left.
 */
export function nextDeckToStudy(rows: DeckRow[], collapsed: Set<string>, deck: string): string | undefined {
  const shown = shownDeckRows(rows, collapsed);
  const at = shown.findIndex((r) => r.deck === deck);
  if (at < 0) return undefined;
  return shown.slice(at + 1).find((r) => !isInDeck(r.deck, deck) && r.due + r.fresh > 0)?.deck;
}

/**
 * Where to go once nothing is left below `deck`: the first deck from the top of the list (as
 * shown) that has something to study. Only decks before `deck` count, and not its parents, whose
 * counts still include the cards just studied. Undefined when the top of the list has nothing.
 */
export function earlierDeckToStudy(rows: DeckRow[], collapsed: Set<string>, deck: string): string | undefined {
  const shown = shownDeckRows(rows, collapsed);
  const at = shown.findIndex((r) => r.deck === deck);
  if (at < 0) return undefined;
  return shown.slice(0, at).find((r) => !isInDeck(deck, r.deck) && r.due + r.fresh > 0)?.deck;
}

/**
 * The deck list's rows with WaniKani as one more top-level deck, its reviews due and its lessons
 * new, as Today's header counts it: for what counts everything waiting away from Today (the study
 * reminder and the icon's badge; not the counts sent to dundundun, whose Franki task has a WaniKani task of its own). Null counts (WaniKani off, or not read yet) add nothing.
 */
export function withWaniKaniRow(rows: DeckRow[], wanikani: { reviews: number; lessons: number } | null): DeckRow[] {
  if (!wanikani) return rows;
  const { reviews: due, lessons: fresh } = wanikani;
  return [...rows, { deck: 'WaniKani', name: 'WaniKani', depth: 0, due, fresh, total: due + fresh, unstudied: fresh }];
}

/**
 * What's waiting across the whole deck list. A top-level row's counts already include its
 * subdecks, so adding every row would count a subdeck's cards twice: only the top ones are summed.
 */
export function deckListTotals(rows: DeckRow[]): { due: number; fresh: number } {
  let due = 0;
  let fresh = 0;
  for (const r of rows) {
    if (r.depth !== 0) continue;
    due += r.due;
    fresh += r.fresh;
  }
  return { due, fresh };
}

/**
 * The most new cards a day `deck` can start: its own limit, or less where the subdecks holding its new cards allow less
 * between them. A daily goal can set a deck to 148 a day while three tiers under it allow 10 each, and divided by 148
 * two weeks of new cards read as 2 days. `waiting` is each deck's own new cards that can come up.
 */
export function newCardsADay(deck: string, waiting: ReadonlyMap<string, number>, limitOf: (deck: string) => number): number {
  const limit = limitOf(deck);
  const children = new Set<string>();
  const depth = deck.split('::').length;
  for (const d of waiting.keys()) if (d !== deck && isInDeck(d, deck)) children.add(d.split('::').slice(0, depth + 1).join('::'));
  // With no new cards under it the deck's own limit is the rate, so it still reads as out of cards.
  if (!children.size) return limit;
  let reachable = waiting.get(deck) ?? 0;
  for (const child of children) reachable += newCardsADay(child, waiting, limitOf);
  return Math.min(limit, reachable);
}

/**
 * The deck list: every deck, nested, with what studying it would show. `listed` adds decks that
 * hold no cards (`listedDecks`): Anki lists an empty deck too. `position` orders siblings (`deckTree`).
 */
export const deckRows = (...a: Parameters<typeof deckRowsSteps>): DeckRow[] => atOnce(deckRowsSteps(...a));

/** `deckRows` a deck at a time (`inSlices`): each is a queue of its own, built from every card under it. */
export function* deckRowsSteps(input: TreeQueueInput, listed: Iterable<string> = [], position?: (deck: string) => number | undefined): Generator<void, DeckRow[]> {
  // A tier subdeck has no row of its own, but its cards still count in every deck above it: the counts
  // below are taken over all of `input`, not over the rows that are shown.
  const byHome = new Map<string, Card[]>();
  for (const [deck, cards] of input.cardsByDeck) {
    for (const c of cards) {
      const h = input.homeDeckOf ? input.homeDeckOf(c) : deck;
      (byHome.get(h) ?? byHome.set(h, []).get(h)!).push(c);
    }
  }
  const startedNotes = new Set<string>();
  for (const cards of input.cardsByDeck.values()) for (const c of cards) if (c.sched.state !== 0) startedNotes.add(c.noteId);
  const rows: DeckRow[] = [];
  const limitOf = (deck: string) => input.newPerDayFor?.(deck) ?? input.paramsFor?.(deck)?.newPerDay ?? NEW_PER_DAY;
  // Each deck's new cards that can come up, by the deck they're studied in, its own alone (`newCardsADay`).
  const waiting = new Map<string, number>();
  const canComeUp = (c: Card) => c.sched.state === 0 && !input.skillCards.has(c.id) && !input.held?.has(c.id);
  for (const [deck, cards] of input.cardsByDeck) {
    const n = studiable(cards).filter(canComeUp).length;
    if (n) waiting.set(deck, n);
  }
  for (const node of deckTree([...input.cardsByDeck.keys(), ...listed], position)) {
    if (isTierDeck(node.deck)) continue;
    yield;
    const q = treeQueue(node.deck, input);
    let total = 0;
    let unstudied = 0;
    const unstarted = new Set<string>();
    let all = 0;
    for (const [deck, cards] of input.cardsByDeck) {
      if (!isInDeck(deck, node.deck)) continue;
      all += cards.filter((c) => !c.retired).length;
      const open = studiable(cards);
      total += open.length;
      for (const c of open) {
        if (!canComeUp(c)) continue;
        unstudied++;
        if (!startedNotes.has(c.noteId) && !input.skillWords?.has(c.noteId)) unstarted.add(c.noteId);
      }
    }
    const cap = input.gateFor?.(node.deck);
    const gate = cap === undefined ? undefined : { inProgress: inProgressCount(node.deck, input.cardsByDeck, input.skillCards), cap };
    const newPerDay = newCardsADay(node.deck, waiting, limitOf);
    // By the deck a card came from, not a filtered deck it's in: a deck's totals are its own notes.
    const home: Card[] = [];
    for (const [deck, cards] of byHome) if (isInDeck(deck, node.deck)) for (const c of cards) home.push(c);
    const totals = deckTotals(home, input.skillCards, input.now ?? new Date(), input.dayStartsAtHour);
    const filtered = !!input.paramsFor?.(node.deck)?.filtered;
    const course = input.boostFor?.(node.deck)?.course;
    const fromCourse = course ? q.fresh.filter((c) => course.has(c.noteId)).length : 0;
    rows.push({ ...node, due: q.due.length, fresh: q.fresh.length, total, unstudied, unstarted: unstarted.size, fromCourse, cards: all, totals, newPerDay, ...(gate ? { gate } : {}), ...(filtered ? { filtered } : {}) });
  }
  return rows;
}

/**
 * Reviews due today under `root` that a lookalike seen lately holds back until tomorrow (`heldCards`,
 * lookalikes.ts). Held new cards aren't counted: others take their place within the day's limit.
 */
export function heldDue(root: string, cardsByDeck: Map<string, Card[]>, held: Set<string> | undefined, now: Date, dayStartsAtHour: number): number {
  if (!held?.size) return 0;
  let n = 0;
  for (const [deck, cards] of cardsByDeck) {
    if (!isInDeck(deck, root)) continue;
    for (const c of studiable(cards)) {
      if (held.has(c.id) && c.sched.state === 2 && !isBuried(c, now, dayStartsAtHour) && isDue(c, now, dayStartsAtHour)) n++;
    }
  }
  return n;
}

/** Cards grouped by the deck each is studied in (`cardDeck`): its filtered deck, its own, else its note's. */
export function groupByDeck(cards: Card[], deckOfNote: Map<string, string>): Map<string, Card[]> {
  const out = new Map<string, Card[]>();
  for (const c of cards) {
    const deck = cardDeck(c, deckOfNote.get(c.noteId) ?? 'Imported');
    (out.get(deck) ?? out.set(deck, []).get(deck)!).push(c);
  }
  return out;
}

/**
 * A deck setting that its subdecks share: the deck's own, else its nearest ancestor's ("A::B::C"
 * falls back to "A::B", then "A"), else undefined for the caller's default.
 */
export function inheritedSetting<K extends keyof DeckSettings>(deck: string, all: Map<string, DeckSettings>, key: K): DeckSettings[K] | undefined {
  for (const d of deckLineage(deck).reverse()) {
    const v = all.get(d)?.[key];
    if (v !== undefined) return v;
  }
  return undefined;
}

/** The fonts a deck's cards cycle through: its own list, else its nearest ancestor's; none means the app's font. */
export function deckCardFonts(deck: string, all: Map<string, DeckSettings>): AppFont[] {
  return (inheritedSetting(deck, all, 'cardFonts') ?? []).filter(isAppFont);
}
