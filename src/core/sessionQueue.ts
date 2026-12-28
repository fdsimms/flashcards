import { cardDeck, isInDeck } from './deckTree';
import { isBuried, isTodaysStep, splitSteps, studiable, type Queue } from './queue';
import type { Card } from './types';

/**
 * A study session's queue between full builds, as Anki keeps it: built once (`treeQueue`, through
 * `keepSessionOrder`), then each answer takes cards off it rather than the whole queue being built
 * again from every card in the collection, which held up the next card and Show answer on a big one.
 *
 * Daily limits need nothing after an answer: a card took its place in the limits when the queue was
 * built, so answering it uses no more room. Holds and burying only take cards out, so the answer says
 * which. What an answer can't do here is bring a card in that wasn't queued (a word a hold just
 * released, room a progress gate just freed): Review builds the queue again when its mixed stretch
 * runs out, and those come then, as they would the next time the deck is opened.
 */
export interface SessionQueue {
  /** The mixed stretch still to come (`Queue.main`), in the order the queue was built in. */
  main: Card[];
  /** Today's learning steps still to come, due now or later today, shown by the clock (`splitSteps`). */
  steps: Card[];
}

/** What one answer changed: the cards it wrote (the answered card, siblings it buried), and the cards it takes out of the session. */
export interface AnswerStep {
  /** The cards as the answer left them. */
  changed: readonly Card[];
  /** Whether the answer takes a card out: a sibling it buried, or a card it holds back (a lookalike, a reverse card back to waiting). */
  leaves: (card: Card) => boolean;
  /** Whether a card the answer changed comes back today as a learning step in this session (`isTodaysStep`, and still studied here). */
  returns: (card: Card) => boolean;
}

/**
 * The answers since the queue was last built, each kept by the card list it made, so a build can tell
 * an answer's cards from anything else's. `readTo` once the queue has read a list: a link kept past that
 * holds the list before it, which holds the one before, so every answer of a session stayed in memory,
 * a whole collection's cards each, until iOS ended the app.
 */
export function answerTrail() {
  const links = new WeakMap<readonly Card[], { from: readonly Card[]; step: AnswerStep }>();
  return {
    add(from: readonly Card[], to: readonly Card[], step: AnswerStep): void {
      links.set(to, { from, step });
    },
    /** The answers that lead from `base` to `cards`, oldest first. Undefined when something but an answer changed the cards between them. */
    since(base: readonly Card[], cards: readonly Card[]): AnswerStep[] | undefined {
      const steps: AnswerStep[] = [];
      for (let at = cards; at !== base;) {
        const link = links.get(at);
        if (!link) return undefined;
        steps.unshift(link.step);
        at = link.from;
      }
      return steps;
    },
    /** The queue has read `cards`: drops the link back, so the lists before it can be freed. */
    readTo(cards: readonly Card[]): void {
      links.delete(cards);
    },
  };
}

/**
 * Whether an answered card comes back in this session as one of today's learning steps, as `treeQueue`
 * gathers them: still studied in `root`, not suspended (a leech) or buried, and a step due today.
 */
export function comesBackToday(card: Card, a: { root: string; noteDeck: string; now: Date; dayStartsAtHour: number }): boolean {
  return isInDeck(cardDeck(card, a.noteDeck), a.root) && studiable([card]).length > 0 && !isBuried(card, a.now, a.dayStartsAtHour) && isTodaysStep(card, a.now, a.dayStartsAtHour);
}

/** The session a built queue starts: its mixed stretch, and every one of today's learning steps, shown yet or not. */
export function sessionOf(queue: Queue): SessionQueue {
  const inMain = new Set(queue.main.map((c) => c.id));
  return { main: queue.main, steps: [...queue.order.filter((c) => !inMain.has(c.id)), ...(queue.later ?? [])] };
}

/**
 * The session after an answer: the cards it changed and the ones it takes out leave the queue, and
 * a changed card that is now one of today's learning steps (Again, a new card's first step) joins
 * the steps, to come up by the clock. Every other card keeps its place.
 */
export function afterAnswer(session: SessionQueue, step: AnswerStep): SessionQueue {
  const changed = new Set(step.changed.map((c) => c.id));
  const stays = (c: Card) => !changed.has(c.id) && !step.leaves(c);
  return {
    main: session.main.filter(stays),
    steps: [...session.steps.filter(stays), ...step.changed.filter((c) => !step.leaves(c) && step.returns(c))],
  };
}

/**
 * The session as a `Queue` at `now`, laid out as `treeQueue` lays one out: the steps due now, then the
 * mixed stretch, then the steps within the learn-ahead limit. The counts (`due`, `fresh`) come from
 * the same cards; their order within each isn't read.
 */
export function presentSession(session: SessionQueue, now: Date, learnAheadMinutes: number): Queue {
  const steps = splitSteps(session.steps, now, learnAheadMinutes);
  return {
    due: [...steps.now, ...session.main.filter((c) => c.sched.state !== 0), ...steps.ahead],
    fresh: session.main.filter((c) => c.sched.state === 0),
    order: [...steps.now, ...session.main, ...steps.ahead],
    main: session.main,
    later: steps.later,
  };
}
