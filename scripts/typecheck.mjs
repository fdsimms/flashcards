// `npm run typecheck`, part of `npm run verify` and CI: tsc, failing on a name nothing uses as well as on a type error.
// `noUnusedLocals` isn't on in tsconfig.json because hundreds of files import React only for JSX, which doesn't need
// it: those lines are left out here, and any other name left behind by a change fails.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const UNUSED_REACT = /: error TS6133: 'React' is declared but its value is never read\.$/;

const tsc = fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url));
const { status, stdout, stderr } = spawnSync(process.execPath, [tsc, '--noEmit', '--noUnusedLocals', '--pretty', 'false'], {
  cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8', maxBuffer: 1 << 28,
});

const lines = `${stdout ?? ''}${stderr ?? ''}`.split('\n').filter((line) => line.trim());
const problems = lines.filter((line) => !UNUSED_REACT.test(line));
for (const line of problems) console.log(line);
// tsc ends with 0 when it finds nothing and 1 or 2 when it does. Any other end, or a 1 with nothing said, is tsc failing.
const finished = status === 0 || ((status === 1 || status === 2) && lines.length > 0);
if (!finished) console.log(`tsc didn't finish (exit code ${status}).`);
if (problems.length > 0 || !finished) process.exitCode = 1;
