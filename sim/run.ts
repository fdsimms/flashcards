import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { ARMS, run } from './arms';
import { readyBy } from './course';
import { BEGINNER } from './learner';
import { report } from './report';
import { sentencesFor } from './sentences';
import { PRACTICE } from './study';
import { wordList } from './wordList';
import type { Language } from '../src/reader/api';
import { LANGUAGES } from '../src/reader/languages';
import { COURSES } from '../src/tools/courses';

/** `npm run sim -- <arm> [--days 180] [--seed 1] ...`: one arm, its result written as JSON and a few lines of it printed. sim/README.md says what each means. */
const args = process.argv.slice(2);
const out = 'node_modules/.cache/sim';
const given = (name: string): number | undefined => { const i = args.indexOf(`--${name}`); return i < 0 ? undefined : Number(args[i + 1]); };
const option = (name: string, fallback: number): number => given(name) ?? fallback;
if (args[0] === 'course') {
  for (const language of Object.keys(COURSES) as Language[]) for (const r of readyBy(language, wordList(language, []))) if (r.ready !== r.unit && (r.ready === undefined || r.ready > r.unit)) console.log(`${LANGUAGES[language].name} Unit ${r.unit + 1} ${r.what} ${r.id}: ${r.have} of 5 words by its own unit, enough by ${r.ready === undefined ? 'no unit' : `unit ${r.ready + 1}`}`);
  process.exit(0);
}
if (args[0] === 'sentences') {
  const { ok, lines } = sentencesFor(args.slice(1));
  console.log(lines.join('\n'));
  // Everything is out before the exit, which on a Mac would cut short what goes to a pipe.
  await new Promise((written) => process.stdout.write('', written));
  process.exit(ok ? 0 : 1);
}
if (args[0] === 'report') {
  console.log(report(out));
  process.exit(0);
}
const arm = ARMS.find((a) => a.id === args[0]);
if (!arm) {
  console.log(`Which arm? One of (or course, for whether each unit's words are enough to start its grammar, sentences, for every sentence a course asks, or report, for a table of the results so far):\n${ARMS.map((a) => `  ${a.id.padEnd(21)}${a.about}`).join('\n')}`);
  process.exit(1);
}
const common = readFileSync(`server/reader/src/franki_reader/data/${arm.language}_common.txt`, 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));
const strength = option('practice', 1);
const twins = option('twins', 1);
const memory = option('memory', BEGINNER.memory);
const seed = option('seed', 1);
const began = Date.now();
const drills = given('drills');
const result = run({ ...arm, drillsPerDay: drills }, wordList(arm.language, common), {
  days: option('days', 180), seed, minutes: option('minutes', 60), tuneEvery: option('tune-every', 3),
  practice: { passing: PRACTICE.passing * strength, recalled: PRACTICE.recalled * strength },
  profile: { ...BEGINNER, memory, interference: BEGINNER.interference * twins },
});
if (!existsSync(out)) mkdirSync(out, { recursive: true });
const name = [arm.id, `s${seed}`, ...(strength === 1 ? [] : [`p${strength}`]), ...(twins === 1 ? [] : [`t${twins}`]), ...(memory === BEGINNER.memory ? [] : [`m${memory}`]), ...(drills === undefined ? [] : [`d${drills}`])].join('-');
writeFileSync(`${out}/${name}.json`, JSON.stringify(result));
const last = result.checks[result.checks.length - 1];
console.log(`${name}: ${result.days.length} days in ${Math.round((Date.now() - began) / 1000)} s, ${last.started} words started, ${Math.round(last.known.see)} known, ${last.points} grammar points and ${last.frames} sentence cards started`);
