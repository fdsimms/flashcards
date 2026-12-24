/**
 * What reaches `main` deploys itself to the server (server/update.sh), so a job's own GitHub token may
 * read and nothing more. A workflow that names no permissions gets whatever the repository's setting gives.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const DIR = join(__dirname, '../.github/workflows');

it.each(readdirSync(DIR))('%s names its permissions, and only to read', (name) => {
  const source = readFileSync(join(DIR, name), 'utf8');
  const block = /^permissions:\n((?: {2}\S.*\n)+)/m.exec(source)?.[1] ?? '';
  expect(block, `${name} has no top-level permissions block`).not.toBe('');
  // Every block, so a job can't widen its own.
  const granted = [...source.matchAll(/^( *)permissions:(.*)\n((?:\1 {2}\S.*\n)*)/gm)].map((m) => m[2] + m[3]).join('\n');
  expect(granted).not.toMatch(/write/);
});
