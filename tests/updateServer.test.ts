import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * server/update.sh, which the server runs unattended every 15 minutes, against a docker that only
 * writes down what it was asked and answers from the test's `state` file: a service per line,
 * "name startedAt status health".
 */
const SCRIPT = join(__dirname, '../server/update.sh');

const DOCKER = `#!/bin/sh
echo "$*" >> "$FAKE/asked"
case "$*" in
  "compose config --services") cut -d' ' -f1 "$FAKE/state" ;;
  "compose config") echo "name: server" ;;
  "compose ps -q "*) for last; do :; done; grep -q "^$last " "$FAKE/state" && echo "$last" ;;
  "compose ps -aq") cut -d' ' -f1 "$FAKE/state" ;;
  "compose restart "*) [ ! -e "$FAKE/restart-fails" ] ;;
  "compose up "*) if [ -e "$FAKE/up-fails" ]; then echo "no space left" >&2; exit 1; fi ;;
  "inspect -f {{.State.Health.Status}} "*) sed -n "s/^$4 [^ ]* [^ ]* //p" "$FAKE/state" ;;
  # A service in the state "restarts" is running each time it's asked about, started anew.
  "inspect "*) n=$(cat "$FAKE/n" 2>/dev/null || echo 0); echo $((n + 1)) > "$FAKE/n"; grep -v ' missing$' "$FAKE/state" | sed "s/ t1 restarts$/ t$n running/" ;;
esac
`;

let dir: string;
let server: string;

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, encoding: 'utf8' }).trim();

function change(file: string, text: string): string {
  const main = join(dir, 'main');
  writeFileSync(join(main, file), text);
  git(main, 'add', '-A');
  git(main, 'commit', '-qm', `Change ${file}`);
  return git(main, 'rev-parse', 'HEAD');
}

const state = (...services: string[]) => writeFileSync(join(dir, 'state'), services.join('\n') + '\n');
const flag = (name: string) => writeFileSync(join(dir, name), '');
const record = (name = 'franki-deployed') => {
  const path = join(server, '.git', name);
  return existsSync(path) ? readFileSync(path, 'utf8').trim() : null;
};

/** One run of the timer: how it ended, what it logged, and what it asked docker to do. */
function update() {
  rmSync(join(dir, 'asked'), { force: true });
  const run = spawnSync('sh', [join(server, 'server/update.sh')], {
    encoding: 'utf8',
    env: { ...process.env, FAKE: dir, FRANKI_UPDATE_LOOKS: '9', PATH: `${join(dir, 'bin')}:${process.env.PATH}` },
  });
  const asked = existsSync(join(dir, 'asked')) ? readFileSync(join(dir, 'asked'), 'utf8').split('\n') : [];
  return {
    status: run.status,
    log: run.stdout + run.stderr,
    builds: asked.filter((a) => a.includes('--build')).length,
    ups: asked.filter((a) => a.startsWith('compose up')).length,
    pruned: asked.some((a) => a.startsWith('image prune')),
    asked,
  };
}

const UP = ['mcp t1 running', 'reader t1 running healthy'];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'update-'));
  mkdirSync(join(dir, 'bin'));
  const stubs = { docker: DOCKER, sleep: '#!/bin/sh\n', timeout: '#!/bin/sh\nshift\nexec "$@"\n' };
  for (const [name, text] of Object.entries(stubs)) {
    writeFileSync(join(dir, 'bin', name), text);
    chmodSync(join(dir, 'bin', name), 0o755);
  }
  const main = join(dir, 'main');
  mkdirSync(join(main, 'server'), { recursive: true });
  git(main, 'init', '-q', '-b', 'main');
  cpSync(SCRIPT, join(main, 'server/update.sh'));
  change('server/Caddyfile', 'one');
  server = join(dir, 'server-copy');
  git(dir, 'clone', '-q', main, server);
  state(...UP);
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('update.sh', () => {
  it('deploys a change once its services are up, then does nothing until the next', () => {
    const first = update();
    expect(first).toMatchObject({ status: 0, builds: 1, pruned: true });
    expect(first.log).toContain('Updated.');
    expect(record()).toBe(git(join(dir, 'main'), 'rev-parse', 'HEAD'));
    expect(update()).toMatchObject({ status: 0, log: '', ups: 0 });

    // Something outside server/ isn't a reason to.
    change('README.md', 'x');
    expect(update()).toMatchObject({ status: 0, log: '', ups: 0 });
    const next = change('server/mcp.py', 'x');
    expect(update()).toMatchObject({ status: 0, builds: 1 });
    expect(record()).toBe(next);
  });

  it('does not count a deploy whose service never comes up, and looks again without rebuilding', () => {
    update();
    const good = record();
    const bad = change('server/mcp.py', 'broken');
    state('mcp t1 exited', UP[1]);
    const failed = update();
    expect(failed).toMatchObject({ status: 1, builds: 1, pruned: false });
    expect(failed.log).toContain('Not up: mcp (exited).');
    expect(record()).toBe(good);

    const again = update();
    expect(again).toMatchObject({ status: 1, builds: 0, ups: 1, pruned: false });
    expect(again.log.trim().split('\n')).toHaveLength(1);

    // It comes up in the end.
    state(...UP);
    expect(update()).toMatchObject({ status: 0, builds: 0, pruned: true });
    expect(record()).toBe(bad);
    expect(record('franki-started')).toBeNull();
    expect(update()).toMatchObject({ status: 0, log: '', ups: 0 });
  });

  it.each([
    ['mcp t1 restarting', 'mcp (restarting)'],
    // Running each time it's looked at, but started anew.
    ['mcp t1 restarts', 'keeps restarting'],
    ['mcp t1 running unhealthy', 'mcp (running unhealthy)'],
    ['mcp t1 running starting', 'mcp (running starting)'],
    ['mcp t1 missing', 'mcp (missing)'],
  ])('does not take "%s" for up', (service, said) => {
    state(service, UP[1]);
    const run = update();
    expect(run.status).toBe(1);
    expect(run.log).toContain(said);
    expect(record()).toBeNull();
  });

  it('builds the fix for a deploy that never came up', () => {
    update();
    change('server/mcp.py', 'broken');
    state('mcp t1 exited', UP[1]);
    update();
    const fix = change('server/mcp.py', 'fixed');
    state(...UP);
    expect(update()).toMatchObject({ status: 0, builds: 1 });
    expect(record()).toBe(fix);
  });

  it('builds again after a build that failed', () => {
    flag('up-fails');
    expect(update().status).not.toBe(0);
    expect(record()).toBeNull();
    rmSync(join(dir, 'up-fails'));
    expect(update()).toMatchObject({ status: 0, builds: 1 });
  });

  it('leaves .env readable by its owner only, with something to deploy or not', () => {
    const env = join(server, 'server/.env');
    const mode = () => (statSync(env).mode & 0o777).toString(8);
    writeFileSync(env, 'DOMAIN=example.com\n');
    chmodSync(env, 0o644);
    expect(update()).toMatchObject({ status: 0, builds: 1 });
    expect(mode()).toBe('600');
    chmodSync(env, 0o644);
    expect(update()).toMatchObject({ status: 0, log: '', ups: 0 });
    expect(mode()).toBe('600');
    expect(readFileSync(env, 'utf8')).toBe('DOMAIN=example.com\n');
  });

  it('still updates when the mode of .env cannot be changed', () => {
    writeFileSync(join(server, 'server/.env'), '');
    writeFileSync(join(dir, 'bin/chmod'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    const run = update();
    expect(run).toMatchObject({ status: 0, builds: 1 });
    expect(run.log).toContain("Couldn't make .env readable by its owner only.");
  });

  it('still updates when the reader that stopped answering will not restart', () => {
    update();
    change('server/mcp.py', 'the fix');
    flag('restart-fails');
    state(UP[0], 'reader t1 running unhealthy');
    const run = update();
    expect(run.asked).toContain('compose restart reader');
    expect(run.builds).toBe(1);
  });
});
