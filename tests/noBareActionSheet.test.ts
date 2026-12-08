/**
 * Every action sheet opens through `showActionSheet` (src/ui/actionSheet.ts), never
 * `ActionSheetIOS.showActionSheetWithOptions` directly. A bare call from a button (the ⋯ on a deck's
 * row, a toolbar menu) shows a second sheet when the button is double tapped.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.tsx?$/.test(name) ? [p] : [];
  });
}

describe('action sheets', () => {
  it('open through showActionSheet', () => {
    const bare = sourceFiles(join(ROOT, 'src'))
      .map((f) => relative(ROOT, f))
      .filter((f) => f !== 'src/ui/actionSheet.ts')
      .filter((f) => readFileSync(join(ROOT, f), 'utf8').includes('ActionSheetIOS'));
    expect(bare).toEqual([]);
  });
});
