// `npm run verify`: the typecheck, and the suite in your zone and in UTC+14 as CI runs it, all at
// once (one after another they take nearly twice as long), then any line this branch removes that
// marks a choice of the owner's (scripts/removed-decisions.cjs), then `git status --short`. Each step's
// output is held until it ends, so two never mix, and the steps that failed are named again last.
import { spawn, spawnSync } from 'node:child_process';

const STEPS = [
  { name: 'typecheck', command: 'node scripts/typecheck.mjs' },
  { name: 'vitest run', command: 'vitest run' },
  { name: 'vitest run in UTC+14', command: 'vitest run', env: { TZ: 'Pacific/Kiritimati' } },
];

/** Runs one step to its end, prints what it said, and says whether it passed. */
function run({ name, command, env }) {
  return new Promise(resolve => {
    const started = Date.now();
    const output = [];
    // npm puts node_modules/.bin on the PATH; the shell finds the command there.
    const child = spawn(command, { shell: true, env: { ...process.env, ...env } });
    child.stdout.on('data', chunk => output.push(chunk));
    child.stderr.on('data', chunk => output.push(chunk));
    // Null when a signal ended it, which is a failure too.
    child.on('close', code => {
      const passed = code === 0;
      const seconds = Math.round((Date.now() - started) / 1000);
      console.log(`\n${passed ? 'Passed' : 'FAILED'}: ${name} (${seconds}s)`);
      process.stdout.write(Buffer.concat(output));
      resolve(passed);
    });
  });
}

const passed = await Promise.all(STEPS.map(run));
const failed = STEPS.filter((_, i) => !passed[i]);
if (failed.length > 0) {
  console.log(`\nFAILED: ${failed.map(step => step.name).join(', ')}`);
  process.exitCode = 1;
} else {
  spawnSync(process.execPath, ['scripts/removed-decisions.cjs'], { stdio: 'inherit' });
  console.log('\nAll passed. git status:');
  process.exitCode = spawnSync('git', ['status', '--short'], { stdio: 'inherit' }).status ?? 1;
}
