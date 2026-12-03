/**
 * Whether a navigation action would push a screen on top of an identical copy of itself (the same
 * route with the same params), which nothing in the app means to do. A quick double tap on a button
 * that pushes a screen sends the push twice before the new screen covers the button, so without
 * this check two copies of the screen land on the stack, one under the other, and Back shows the
 * second. The root stack drops such a push (`src/app/_layout.tsx`), so every button is covered
 * without each guarding its own taps.
 *
 * Only a push: a navigate to the screen already on top is already a no-op.
 */

interface StackRoute {
  name: string;
  params?: object;
}

interface StackState {
  key?: string;
  index: number;
  routes: readonly StackRoute[];
}

interface Action {
  type: string;
  target?: string;
  payload?: unknown;
}

export function isRepeatPush(state: StackState, action: Action): boolean {
  if (action.type !== 'PUSH') return false;
  if (action.target && action.target !== state.key) return false;
  const payload = action.payload as { name?: unknown; params?: unknown } | undefined;
  const top = state.routes[state.index];
  if (!top || !payload || payload.name !== top.name) return false;
  return sameParams(payload.params, top.params);
}

/**
 * Expo Router's own bookkeeping (preview and animation flags) rides along in params under keys
 * starting `__internal`; it says how the screen was reached, not which screen it is.
 */
const internal = (key: string) => key.startsWith('__internal');

function sameParams(a: unknown, b: unknown): boolean {
  return equal(strip(a), strip(b));
}

function strip(params: unknown): Record<string, unknown> {
  if (!params || typeof params !== 'object') return {};
  return Object.fromEntries(Object.entries(params).filter(([k, v]) => !internal(k) && v !== undefined));
}

function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => equal((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}
