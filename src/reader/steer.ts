/**
 * One row of the end view's "For the next ones" card: what is selected, and whether the server has
 * it yet. A tap is saved at once, so the row has to say so. Saves go one at a time in the order
 * tapped, so the server ends on the last one, and a failure puts the selection back on the last
 * choice the server took.
 */
export type SteerState<T> = { step: T; status: 'saving' | 'saved' | null; failed: unknown };

export type Steer<T> = {
  get: () => SteerState<T>;
  subscribe: (listener: () => void) => () => void;
  choose: (step: T, save: () => Promise<unknown>) => Promise<void>;
};

export function createSteer<T>(initial: T): Steer<T> {
  let state: SteerState<T> = { step: initial, status: null, failed: null };
  let confirmed = initial;
  let latest = 0;
  let queue: Promise<void> = Promise.resolve();
  const listeners = new Set<() => void>();
  const set = (next: SteerState<T>) => {
    state = next;
    listeners.forEach((l) => l());
  };
  return {
    get: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    choose: (step, save) => {
      const mine = ++latest;
      set({ step, status: 'saving', failed: null });
      queue = queue.then(async () => {
        try {
          await save();
          confirmed = step;
          if (mine === latest) set({ step, status: 'saved', failed: null });
        } catch (e) {
          if (mine === latest) set({ step: confirmed, status: null, failed: e });
        }
      });
      return queue;
    },
  };
}
