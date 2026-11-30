/**
 * A value built from props that only changes when what the props show changes, not when a handler in
 * them is a new closure. Review's header needs it: expo-router hands a `Stack.Toolbar` to the
 * navigator again whenever its children are new elements, and a navigator update during the commit
 * re-renders the stack and rebuilds the native header (every menu item) before the frame is drawn.
 * Every Review render made new closures for the menu's handlers, so Show answer paid for that
 * several times over before the answer appeared.
 *
 * The handlers in the built value are stand-ins that call the latest render's function at the same
 * path, so a tap always runs what the screen last rendered.
 */

type Fn = (...args: never[]) => unknown;

export interface SteadyCache<R> {
  key?: string;
  built?: R;
  /** The props of the latest render, which the stand-ins call into. */
  latest?: unknown;
}

/**
 * What a value shows: everything but its functions' identity. A function counts as there or not,
 * so a handler that appears or goes (Reposition only for a new card) still changes the key.
 */
export function steadyKey(props: unknown): string {
  return JSON.stringify(props, (_k, v: unknown) => (typeof v === 'function' ? '\u0192' : v)) ?? '';
}

function at(root: unknown, path: readonly string[]): unknown {
  let v = root;
  for (const k of path) {
    if (v === null || typeof v !== 'object') return undefined;
    v = (v as Record<string, unknown>)[k];
  }
  return v;
}

/** `value` with each function, however deep in plain objects and arrays, replaced by one that calls `latest()`'s at the same path. */
function withStandIns<T>(value: T, latest: () => unknown, path: string[] = []): T {
  if (typeof value === 'function') {
    return ((...args: never[]) => {
      const fn = at(latest(), path);
      return typeof fn === 'function' ? (fn as Fn)(...args) : undefined;
    }) as T;
  }
  if (Array.isArray(value)) return value.map((v, i) => withStandIns(v, latest, [...path, String(i)])) as T;
  if (value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = withStandIns(v, latest, [...path, k]);
    return out as T;
  }
  return value;
}

/**
 * `build(props)`, kept in `cache` and returned again until `steadyKey(props)` changes. Called during
 * render: it records `props` as the latest every time, so the stand-ins it built with call this
 * render's handlers.
 */
export function steadyBuild<P, R>(cache: SteadyCache<R>, props: P, build: (props: P) => R): R {
  cache.latest = props;
  const key = steadyKey(props);
  if (cache.key !== key || !('built' in cache)) {
    cache.key = key;
    cache.built = build(withStandIns(props, () => cache.latest));
  }
  return cache.built as R;
}
