/**
 * iOS starts Franki with no window to download podcast episodes, and Expo starts JavaScript only for a
 * window. plugins/withBackgroundStart.js starts it, and index.ts defines the task. Nothing here can run
 * the Swift, so this checks what it leans on: the files a new version of Expo or React Native can change
 * without anything else failing.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');
const { addBackgroundStart, SELECTOR } = createRequire(__filename)('../plugins/withBackgroundStart.js') as {
  addBackgroundStart: (source: string) => string;
  SELECTOR: string;
};

/** A file's own imports that are there at run time, from this repo or a package. */
function importsOf(source: string): string[] {
  return [...source.matchAll(/^(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1]);
}

/** Every file of the app's own that importing `path` loads. */
function loadedBy(path: string): string[] {
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const name of importsOf(readFileSync(file, 'utf8'))) {
      if (!name.startsWith('.')) continue;
      const base = resolve(dirname(file), name);
      const found = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((f) => existsSync(f) && statSync(f).isFile());
      if (!found) throw new Error(`${relative(ROOT, file)} imports ${name}, which this test can't find`);
      visit(found);
    }
  };
  visit(join(ROOT, path));
  return [...seen].map((f) => relative(ROOT, f));
}

describe('starting JavaScript with no window', () => {
  const template = () => execFileSync('tar', ['xOf', join(ROOT, 'node_modules/expo/template.tgz'), 'package/ios/HelloWorld/AppDelegate.swift'], { encoding: 'utf8' });

  it("adds the start to Expo's app delegate, once however often it runs", () => {
    const added = addBackgroundStart(template());
    const call = added.indexOf('startJavaScriptIfNoWindow(application)');
    expect(call).toBeGreaterThan(added.indexOf('reactNativeFactory = factory'));
    expect(call).toBeLessThan(added.indexOf('return super.application(application, didFinishLaunchingWithOptions'));
    expect(added).toContain('fileprivate func startJavaScriptIfNoWindow(');
    expect(addBackgroundStart(added)).toBe(added);
  });

  it("stops the build when Expo's app delegate has changed too much to add it", () => {
    expect(() => addBackgroundStart('class AppDelegate {}')).toThrow();
  });

  it('is in app.json', () => {
    expect(JSON.parse(read('app.json')).expo.plugins).toContain('./plugins/withBackgroundStart');
  });

  it("calls a method React Native still has", () => {
    const header = read('node_modules/react-native/Libraries/AppDelegate/RCTRootViewFactory.h');
    const signature = SELECTOR.split(':').filter(Boolean).map((part) => `${part}:\\([^)]*\\)\\w+`).join('\\s+');
    expect(header).toMatch(new RegExp(`- \\(void\\)${signature};`));
  });

  // Expo's proposed fix (expo/expo#56088) opens the whole app in a hidden window. With the phone locked that
  // reads the Keychain settings as the defaults and unregisters the task: see the plugin before updating.
  it("is still the only thing that does: Expo's app delegate starts nothing by itself", () => {
    expect(read('node_modules/expo/ios/Expo/ExpoAppDelegate.swift')).not.toMatch(/startReactNative/);
  });
});

describe('what runs then', () => {
  it('is index.ts, which defines the task before it starts the router', () => {
    expect(JSON.parse(read('package.json')).main).toBe('index.ts');
    expect(importsOf(read('index.ts'))).toEqual(['./src/ui/reader/episodeBackgroundTask', 'expo-router/entry']);
  });

  it("loads none of the app's screens or state, which would read the Keychain with the phone locked", () => {
    const loaded = loadedBy('index.ts');
    expect(loaded).toContain('src/ui/reader/episodeDownloadRun.ts');
    expect(loaded.filter((f) => f.startsWith('src/app/') || f === 'src/ui/AppContext.tsx' || f.endsWith('.tsx'))).toEqual([]);
  });
});
