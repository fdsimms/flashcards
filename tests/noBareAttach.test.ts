/**
 * Every ATTACH and DETACH on the app's own database connection goes through src/db/attached.ts.
 *
 * A DETACH fails while another write's transaction holds the attached file, and the name then stays
 * in use until the app is restarted, failing every later sync or backup that attaches under it. The
 * connection `openRepo` opens is only used in src/db; src/anki attaches packages on a connection
 * opened for one job and closed after it.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const DB = join(__dirname, '..', 'src', 'db');
const BARE = /['"`](ATTACH|DETACH) DATABASE/;

it('attaches and detaches in src/db only through the helper', () => {
  const hits = readdirSync(DB).filter((f) => f.endsWith('.ts') && BARE.test(readFileSync(join(DB, f), 'utf8')));
  expect(hits).toEqual(['attached.ts']);
});
