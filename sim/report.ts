import { readdirSync, readFileSync } from 'node:fs';
import type { Result } from './arms';

const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);

/** One line per arm from the results on disk, seeds averaged: where the hour went, what was started and known at the end, and the exam. */
export function report(dir: string): string {
  const runs = new Map<string, Result[]>();
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const name = f.replace(/\.json$/, '').replace(/-s\d+/, '');
    (runs.get(name) ?? runs.set(name, []).get(name)!).push(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as Result);
  }
  const head = ['arm', 'runs', 'days', 'min/day', 'correct', 'words', 'known', 'say', 'grammar', 'sentences', 'first', 'read', 'listen', 'speak'];
  const rows = [...runs].map(([name, list]) => {
    const last = list.map((r) => r.checks[r.checks.length - 1]);
    const score = (k: 'read' | 'listen' | 'say') => (last[0].exam ? `${Math.round(100 * mean(last.map((c) => mean(c.exam!.map((u) => u[k])))))}%` : '');
    const n = (f: (c: (typeof last)[number]) => number) => String(Math.round(mean(last.map(f))));
    const first = list.map((r) => r.firstFrame ?? r.firstLesson).filter((d) => d !== undefined);
    return [
      name, String(list.length), String(last[0].day), mean(list.map((r) => mean(r.days.map((d) => d.minutes)))).toFixed(0),
      `${Math.round((100 * mean(list.map((r) => r.days.reduce((a, d) => a + d.correct, 0) / r.days.reduce((a, d) => a + d.asked, 0)))))}%`,
      n((c) => c.started), n((c) => c.known.see), n((c) => c.known.say), n((c) => c.points), n((c) => c.frames),
      first.length ? `day ${Math.round(mean(first)) + 1}` : 'never', score('read'), score('listen'), score('say'),
    ];
  });
  const width = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  return [head, ...rows].map((r) => r.map((c, i) => c.padEnd(width[i])).join('  ').trimEnd()).join('\n');
}
