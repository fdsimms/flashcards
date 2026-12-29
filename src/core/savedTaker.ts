import { inSlices, type SliceOptions } from './slices';
import type { Card, Note } from './types';

/** What a pass over the collection wrote while a review was open (`useSkillRelease`, `useVerbCards`). */
export interface Saved { cards: readonly Card[]; notes: readonly Note[] }

/**
 * A session's cards with the saved ones in place of its own, and those of the notes just made after them. The session has gone
 * on since they were written: a card answered (or forgotten) since keeps that, one buried or flagged since stays so, and one
 * deleted since doesn't come back.
 */
export function withSavedCards(cards: Card[], saved: Saved): Card[] {
  if (!saved.cards.length) return cards;
  const byId = new Map(saved.cards.map((c) => [c.id, c]));
  const made = new Set(saved.notes.map((n) => n.id));
  const have = new Set(cards.map((c) => c.id));
  const take = (now: Card): Card => {
    const s = byId.get(now.id);
    if (!s || s.sched.reps !== now.sched.reps) return now;
    return s.buriedAt === now.buriedAt && s.flag === now.flag ? s : { ...s, buriedAt: now.buriedAt, flag: now.flag };
  };
  return [...cards.map(take), ...[...byId.values()].filter((c) => !have.has(c.id) && made.has(c.noteId))];
}

export function withSavedNotes(notes: Map<string, Note>, saved: readonly Note[]): Map<string, Note> {
  if (!saved.length) return notes;
  const next = new Map(notes);
  for (const n of saved) next.set(n.id, n);
  return next;
}

/** Whether two sessions would make the same queue: everything it's built from is the very same thing. */
export function sameSession<S extends object>(a: S, b: S | null | undefined): boolean {
  if (!b) return false;
  const keys = Object.keys(a) as (keyof S)[];
  return keys.length === Object.keys(b).length && keys.every((k) => Object.is(a[k], b[k]));
}

/** A queue built ahead, and the session it's for. */
export interface Ahead<S, B> { session: S; build: B }

/** How many times the queue is built for a session that keeps changing under it, before what was saved goes in without one. */
export const BUILD_TRIES = 4;

/**
 * Takes what a pass saved into the open session together with the queue it makes, built in slices first: building it in one
 * go as the cards came in held up Show answer on the first card. An answer given meanwhile makes that queue out of date, so
 * it's built again from the session as it is by then; what another pass saves meanwhile goes in with it. What was saved
 * always goes in, with a queue or without.
 */
export function savedTaker<S extends { cards: Card[]; notes: Map<string, Note> }, B>(o: {
  /** What the session on screen is built from, or null with no queue drawn yet. */
  drawn: () => S | null;
  /** Whether the session is still open. */
  open: () => boolean;
  build: (session: S) => Generator<unknown, B>;
  /** Puts it in the session, `from` being the one it was built on. */
  show: (saved: Saved, ahead?: Ahead<S, B> & { from: S }) => void;
  onSlice?: SliceOptions['onSlice'];
}): (saved: Saved) => Promise<void> {
  let waiting: Saved | undefined;
  let running: Promise<void> | undefined;
  const run = async () => {
    for (let tries = 0; waiting && o.open(); tries++) {
      const saved: Saved = waiting;
      const from = o.drawn();
      if (!from || tries >= BUILD_TRIES) {
        waiting = undefined;
        o.show(saved);
        continue;
      }
      const session: S = { ...from, cards: withSavedCards(from.cards, saved), notes: withSavedNotes(from.notes, saved.notes) };
      const wanted = () => o.open() && waiting === saved && sameSession(from, o.drawn());
      let build: B | undefined;
      // One that can't be built says so on the screen, which builds it again as it's drawn.
      try { build = await inSlices(o.build(session), { wanted, onSlice: o.onSlice }); } catch { tries = BUILD_TRIES; }
      if (build === undefined || !wanted()) continue;
      waiting = undefined;
      o.show(saved, { from, session, build });
    }
  };
  return (saved) => {
    waiting = waiting ? { cards: [...waiting.cards, ...saved.cards], notes: [...waiting.notes, ...saved.notes] } : saved;
    running ??= run().finally(() => { running = undefined; });
    return running;
  };
}
