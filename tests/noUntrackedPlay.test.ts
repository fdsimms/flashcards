import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
  .flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [join(dir, f.name)] : []));

// A tracked player started with a bare `play()` counts as quiet until it reports, and the next card's sound cuts it off.
it('plays a tracked player with playTracked', () => {
  const bare = files(join(__dirname, '../src/ui'))
    .filter((f) => !f.endsWith('useSoundingButton.ts'))
    .filter((f) => {
      const text = readFileSync(f, 'utf8');
      return /\b(trackPlayer|useTrackedPlayer)\(/.test(text) && /\.play\(\)/.test(text);
    });
  expect(bare).toEqual([]);
});
