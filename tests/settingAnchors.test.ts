/**
 * Settings' search opens the screen a setting is on with the setting's id, and the screen scrolls
 * to the `SettingAnchor` with that id (`src/ui/settingFocus.tsx`). An id spelled differently in the
 * two places fails silently (the screen just stays at the top), so this holds them together.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SETTINGS_ENTRIES } from '../src/core/settingsPages';

const ROOT = join(__dirname, '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.tsx$/.test(name) ? [p] : [];
  });
}

/** Every id given to a `SettingAnchor`, whether one (`id="hints"`) or several (`id={['a', 'b']}`). */
function anchorIds(): Set<string> {
  const ids = new Set<string>();
  for (const file of sourceFiles(join(ROOT, 'src/ui'))) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/<SettingAnchor id=(?:"([^"]+)"|\{\[([^\]]+)\]\})/g)) {
      if (m[1]) ids.add(m[1]);
      else for (const q of m[2].matchAll(/'([^']+)'/g)) ids.add(q[1]);
    }
  }
  return ids;
}

describe('setting anchors', () => {
  const anchors = anchorIds();
  const entryIds = new Set(SETTINGS_ENTRIES.map((e) => e.id));

  it('finds the anchors', () => {
    expect(anchors.size).toBeGreaterThan(10);
  });

  it('gives each anchor the id of a search entry', () => {
    expect([...anchors].filter((id) => !entryIds.has(id))).toEqual([]);
  });

  it('anchors every setting that has no screen of its own, so its page scrolls to it', () => {
    const missing = SETTINGS_ENTRIES.filter((e) => !e.route && !anchors.has(e.id)).map((e) => e.id);
    expect(missing).toEqual([]);
  });

  it('anchors all but one of the settings that share a screen', () => {
    // A deck's options open the list of decks first, so there's no row to scroll to.
    const byRoute = new Map<string, string[]>();
    for (const e of SETTINGS_ENTRIES) {
      if (!e.route || e.page === 'deck') continue;
      byRoute.set(e.route, [...(byRoute.get(e.route) ?? []), e.id]);
    }
    const unanchored = [...byRoute].map(([route, ids]) => [route, ids.filter((id) => !anchors.has(id))] as const).filter(([, ids]) => ids.length > 1);
    expect(unanchored).toEqual([]);
  });

  it('passes the setting along to each screen with an anchor', () => {
    const routes = new Set(SETTINGS_ENTRIES.filter((e) => e.route && anchors.has(e.id)).map((e) => e.route!));
    routes.add('/settings-page');
    const deaf = [...routes].filter((route) => {
      const file = join(ROOT, 'src/app', `${route}.tsx`);
      return !existsSync(file) || !/setting=\{setting\}/.test(readFileSync(file, 'utf8'));
    });
    expect(deaf).toEqual([]);
  });
});
