import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { DEFAULT_COLLECTION_SETTINGS } from '../../src/core/config';
import { cardDeck, isInDeck, queueInput, treeQueue } from '../../src/core/deckTree';
import { answerCounts, isBuried, isDue, siblingsToBury, studiable, type Queue, type StudiedToday } from '../../src/core/queue';
import { review, type RatingValue } from '../../src/core/scheduler';
import { bumpStudied, currentCard, keepSessionOrder } from '../../src/core/session';
import { afterAnswer, answerTrail, comesBackToday, presentSession, sessionOf, type AnswerStep, type SessionQueue } from '../../src/core/sessionQueue';
import type { Card, DeckParams, Note } from '../../src/core/types';
import { NOW, omniNote } from '../support/fixtures';

const H = 4;
const ROOT = 'Languages';
const DECKS = ['Languages::Thai', 'Languages::Polski', 'Languages::Polski::Odmiana'];

/** A seeded random number from 0 to 1, so a failing session can be played again. */
function random(seed: number) {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}

/** A collection of new cards, reviews due today and later, and learning steps, with forward and reverse siblings. */
function collection(seed: number): { notes: Note[]; cards: Card[] } {
  const r = random(seed);
  const notes: Note[] = [];
  const cards: Card[] = [];
  for (let i = 0; i < 60; i++) {
    const note = { ...omniNote({ Entry: `word${i}`, Meaning: `m${i}`, GenerateReverse: i % 3 === 0 ? 'y' : '' }), id: `n${i}`, deck: DECKS[i % DECKS.length] };
    notes.push(note);
    makeCards(note, NOW).forEach((c, k) => {
      const kind = r();
      const card: Card = { ...c, id: `c${i}-${k}`, position: i };
      if (kind < 0.45) { cards.push(card); return; }
      const dueIn = kind < 0.85 ? -r() * 3 : 1 + r() * 10;
      const due = new Date(NOW.getTime() + dueIn * 86400000);
      const last = new Date(due.getTime() - 4 * 86400000);
      const learning = kind > 0.95;
      cards.push({ ...card, sched: { ...card.sched, state: learning ? 1 : 2, due: (learning ? new Date(NOW.getTime() - 60000) : due).toISOString(), lastReview: last.toISOString(), stability: 5 + r() * 20, difficulty: 5, reps: 4, scheduledDays: 4, elapsedDays: 4, learningSteps: learning ? 1 : 0 } });
    });
  }
  return { notes, cards };
}

const params: DeckParams = {
  weights: [], desiredRetention: 0.9, maxInterval: 36500, newPerDay: 8, reviewsPerDay: 45,
  bury: { new: true, reviews: true, interdayLearning: true },
};

/**
 * Plays a session the way Review does, two ways at once: the queue built again from every card after each
 * answer (`keepSessionOrder` over `treeQueue`, what Review did before), and the session taken from the first
 * build and changed only by each answer (`afterAnswer`). Returns the cards each showed, in order.
 */
function play(seed: number, opts: { learnAheadMinutes?: number; reviewsPerDay?: number } = {}) {
  const r = random(seed * 31 + 7);
  const { notes, cards: start } = collection(seed);
  const deckOfNote = new Map(notes.map((n) => [n.id, n.deck]));
  const collectionSettings = { ...DEFAULT_COLLECTION_SETTINGS, dayStartsAtHour: H, learnAheadMinutes: opts.learnAheadMinutes ?? 20 };
  let cards = start;
  let studied = new Map<string, StudiedToday>();
  let startedToday = new Set<string>();
  let now = NOW;
  const build = (prev: Queue | undefined) => {
    const liveById = new Map(cards.map((c) => [c.id, c]));
    // As Review's `stillQueued`: a card the rebuild left out only because an answer used up a limit stays.
    const stillQueued = (old: Card) => {
      const c = liveById.get(old.id);
      return c && studiable([c]).length && !isBuried(c, now, H) && (c.sched.state === 0 || (c.sched.state === 2 && isDue(c, now, H))) ? c : undefined;
    };
    return keepSessionOrder(prev, treeQueue(ROOT, queueInput({
      maintained: () => false, catchUpLimit: undefined, notes, cards, params: new Map([[ROOT, { ...params, reviewsPerDay: opts.reviewsPerDay ?? params.reviewsPerDay }], ['Languages::Polski::Odmiana', { ...params, newPerDay: 2 }]]), studied, startedToday, ownLimitsFor: () => undefined, drills: { perDay: () => Infinity, rank: () => 0 }, collection: collectionSettings, now, cramNew: undefined,
    })), stillQueued);
  };
  let rebuilt = build(undefined);
  let session: SessionQueue = sessionOf(rebuilt);
  const shown: { rebuilt: string[]; kept: string[] } = { rebuilt: [], kept: [] };
  for (let turn = 0; turn < 400; turn++) {
    const kept = presentSession(session, now, collectionSettings.learnAheadMinutes);
    expect(kept.order.map((c) => c.id), `turn ${turn}`).toEqual(rebuilt.order.map((c) => c.id));
    expect([kept.due.length, kept.fresh.length], `turn ${turn}`).toEqual([rebuilt.due.length, rebuilt.fresh.length]);
    const cur = currentCard(rebuilt);
    if (!cur) {
      // Nothing to show now: wait for the next learning step today, or end.
      const next = [...(rebuilt.later ?? [])].sort((a, b) => a.sched.due.localeCompare(b.sched.due))[0];
      if (!next) break;
      now = new Date(new Date(next.sched.due).getTime() + 1000);
      rebuilt = build(rebuilt);
      continue;
    }
    shown.rebuilt.push(cur.id);
    shown.kept.push(currentCard(kept)!.id);
    const rating = (1 + Math.floor(r() * 4)) as RatingValue;
    const when = now;
    const res = review(cur.sched, rating, when, params, { dayStartsAtHour: H });
    const updated: Card = { ...cur, sched: res.sched, buriedAt: undefined };
    const buried = siblingsToBury(cur, cards, params.bury, when, H).map((s) => ({ ...s, buriedAt: when.toISOString() }));
    const changed = new Map([updated, ...buried].map((c) => [c.id, c]));
    cards = cards.map((c) => changed.get(c.id) ?? c);
    studied = bumpStudied(studied, cardDeck(cur, deckOfNote.get(cur.noteId)!), answerCounts(cur, when, H, false), 1);
    if (cur.sched.state === 0) startedToday = new Set([...startedToday, cur.id]);
    // Eight seconds an answer, and now and then a pause long enough for a step to come due.
    now = new Date(when.getTime() + (r() < 0.1 ? 6 * 60000 : 8000));
    session = afterAnswer(session, {
      changed: [updated, ...buried],
      leaves: (c) => buried.some((b) => b.id === c.id),
      returns: (c) => comesBackToday(c, { root: ROOT, noteDeck: deckOfNote.get(c.noteId)!, now, dayStartsAtHour: H }),
    });
    rebuilt = build(rebuilt);
  }
  return shown;
}

describe('afterAnswer', () => {
  it('gives the same queue after every answer as building it again from every card', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const shown = play(seed);
      expect(shown.kept).toEqual(shown.rebuilt);
      expect(shown.rebuilt.length).toBeGreaterThan(20);
    }
  });
  it('does the same with no learn-ahead limit, so a step waits for its own time', () => {
    for (let seed = 1; seed <= 10; seed++) play(seed, { learnAheadMinutes: 0 });
  });
  it('does the same when the reviews fill the review limit and leave no room for new cards', () => {
    for (let seed = 1; seed <= 10; seed++) play(seed, { reviewsPerDay: 25 });
  });
  it('takes out what the answer buried or held, and puts a missed card back among the steps', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((id): Card => ({ ...makeCards(omniNote(), NOW)[0], id }));
    const session: SessionQueue = { main: [a, b, c], steps: [] };
    const missed: Card = { ...a, sched: { ...a.sched, state: 3, due: new Date(NOW.getTime() + 600000).toISOString(), lastReview: NOW.toISOString() } };
    const next = afterAnswer(session, { changed: [missed], leaves: (x) => x.id === 'c', returns: () => true });
    expect(next.main.map((x) => x.id)).toEqual(['b']);
    expect(next.steps).toEqual([missed]);
    // Ten minutes on, the step is due, and comes before the rest.
    expect(presentSession(next, new Date(NOW.getTime() + 11 * 60000), 0).order.map((x) => x.id)).toEqual(['a', 'b']);
    expect(presentSession(next, NOW, 0).order.map((x) => x.id)).toEqual(['b']);
  });
  it("leaves a card a hold released for the next build, as Anki brings in nothing between builds", () => {
    const [a, b] = ['a', 'b'].map((id): Card => ({ ...makeCards(omniNote(), NOW)[0], id }));
    const next = afterAnswer({ main: [a, b], steps: [] }, { changed: [{ ...a, sched: { ...a.sched, state: 2, due: new Date(NOW.getTime() + 5 * 86400000).toISOString() } }], leaves: () => false, returns: () => false });
    expect(next.main.map((x) => x.id)).toEqual(['b']);
  });
});

describe('comesBackToday', () => {
  const [card] = makeCards(omniNote(), NOW);
  const step: Card = { ...card, sched: { ...card.sched, state: 1, due: new Date(NOW.getTime() + 60000).toISOString(), lastReview: NOW.toISOString() } };
  const at = { root: '👅 Languages', noteDeck: omniNote().deck, now: NOW, dayStartsAtHour: H };
  it('brings back a step due today in the deck being studied', () => {
    expect(comesBackToday(step, at)).toBe(true);
    expect(isInDeck(at.noteDeck, at.root)).toBe(true);
  });
  it("doesn't bring back a card suspended as a leech, one studied elsewhere, or one due another day", () => {
    expect(comesBackToday({ ...step, suspended: true }, at)).toBe(false);
    expect(comesBackToday(step, { ...at, root: '🧠 Trivia' })).toBe(false);
    expect(comesBackToday({ ...step, sched: { ...step.sched, due: new Date(NOW.getTime() + 2 * 86400000).toISOString() } }, at)).toBe(false);
  });
});

describe('answerTrail', () => {
  const step = (): AnswerStep => ({ changed: [], leaves: () => false, returns: () => false });
  const list = (): Card[] => [];

  it('gives the answers between two card lists, oldest first', () => {
    const [a, b, c] = [list(), list(), list()];
    const [first, second] = [step(), step()];
    const trail = answerTrail();
    trail.add(a, b, first);
    trail.add(b, c, second);
    expect(trail.since(a, c)).toEqual([first, second]);
    expect(trail.since(a, c)?.[0]).toBe(first);
    expect(trail.since(c, c)).toEqual([]);
  });

  it('gives nothing when something other than an answer made a list', () => {
    expect(answerTrail().since(list(), list())).toBeUndefined();
  });

  it('lets go of the lists before one the queue has read', () => {
    const [a, b, c] = [list(), list(), list()];
    const trail = answerTrail();
    trail.add(a, b, step());
    trail.readTo(b);
    trail.add(b, c, step());
    expect(trail.since(b, c)).toHaveLength(1);
    expect(trail.since(a, c)).toBeUndefined();
  });
});
