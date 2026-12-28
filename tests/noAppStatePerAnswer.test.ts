/**
 * Answering a WaniKani question changes nothing in `useApp()`'s value.
 *
 * Every tab stays mounted under the study screen and draws again when that value changes, and Today reads the
 * whole collection again when WaniKani's log does. With the log and the count of unsent answers in it, each
 * answer did all of that before the next card could be shown or tapped. They're in src/ui/waniKaniAnswers.ts,
 * which a screen follows only while it's in view.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const source = readFileSync(join(__dirname, '..', 'src', 'ui', 'useWaniKani.ts'), 'utf8');

/** The body of a `useCallback` in the hook, up to its dependency list. */
function callback(name: string): string {
  const from = source.indexOf(`const ${name} = useCallback(`);
  expect(from, `${name} is no longer a useCallback in useWaniKani.ts: point this test at what sends an answer now`).toBeGreaterThan(-1);
  return source.slice(from, source.indexOf('\n  }, [', from));
}

it.each(['send', 'flush'])('sets no app-wide state in %s, except why a send failed', (name) => {
  const setters = [...callback(name).matchAll(/\bset[A-Z]\w*(?=\()/g)].map((m) => m[0]);
  expect(setters.filter((s) => s !== 'setProblem')).toEqual([]);
});
