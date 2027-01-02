import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

/**
 * Two files beside each other whose names differ only in capitals (`Reminder.tsx` and `reminder.ts`) are one
 * name to an import on a Mac, which ignores case: `./Reminder` can load the other file. Linux, where CI runs, never shows it.
 */
describe('file names', () => {
  it('differ by more than capitals and the extension', () => {
    const files = execFileSync('git', ['ls-files', 'src', 'modules', 'tests'], { encoding: 'utf8' }).split('\n');
    const seen = new Map<string, Set<string>>();
    for (const file of files) {
      const path = file.replace(/\.(tsx?|jsx?)$/, '');
      if (path === file) continue;
      const key = path.toLowerCase();
      seen.set(key, (seen.get(key) ?? new Set()).add(path));
    }
    expect([...seen.values()].filter((paths) => paths.size > 1).map((paths) => [...paths])).toEqual([]);
  });
});
