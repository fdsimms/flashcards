/**
 * Whether a card is up to be answered, for work that can wait until it isn't. Everything runs on one thread, so counting
 * the decks again (at launch, after the launch sync, after a goal is tuned) held up Show answer on the first cards of a
 * session, on a deck list nobody could see. Pure, with the clock's part passed in, so it's tested.
 */
export function cardUpHold() {
  let up = 0;
  const listeners = new Set<() => void>();
  return {
    isUp: (): boolean => up > 0,
    /** A review that is loading or has a card up. Call the result when it's over: calling it twice is once. */
    raise(): () => void {
      up++;
      let over = false;
      return () => {
        if (over) return;
        over = true;
        if (--up === 0) for (const l of listeners) l();
      };
    },
    /** Told each time the last card goes. */
    onClear(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

export type CardUpHold = ReturnType<typeof cardUpHold>;

/** One for the app: Review raises it (`useCardUp`), the deck list's background counts wait on it (`useDeckRows`). */
export const cardUp = cardUpHold();

/**
 * How long after the last card goes before what waited is started: the screen it goes to usually asks for the same
 * thing itself, or the next deck's cards are already on their way.
 */
export const CLEAR_SETTLE_MS = 300;

/**
 * `run` as background work: at once with no card up, else once it's gone, however many asked meanwhile. `run` gets a check to
 * make between its steps and answers false when it stopped at one (a card came up while it ran), and it is then run again from
 * the start later, since what it had read is out of date by then. What's returned settles once a run has gone through.
 */
export function whileNoCard(hold: CardUpHold, run: (wanted: () => boolean) => Promise<boolean>, later: (f: () => void, ms: number) => unknown = setTimeout): () => Promise<void> {
  let waiting: { done: Promise<void>; settle: (with_: Promise<void>) => void } | undefined;
  const wait = (): Promise<void> => {
    if (!waiting) {
      let settle!: (with_: Promise<void>) => void;
      const done = new Promise<void>((resolve) => { settle = resolve; });
      waiting = { done, settle };
    }
    return waiting.done;
  };
  const start = (): Promise<void> => {
    const asked = waiting;
    waiting = undefined;
    const done = (async () => {
      while (!(await run(() => !hold.isUp()))) if (hold.isUp()) return wait();
    })();
    asked?.settle(done);
    return done;
  };
  hold.onClear(() => later(() => { if (waiting && !hold.isUp()) void start().catch(() => undefined); }, CLEAR_SETTLE_MS));
  return () => (hold.isUp() ? wait() : start());
}
