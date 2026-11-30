import { describe, expect, it } from 'vitest';
import { steadyBuild, steadyKey, type SteadyCache } from '../../src/core/steady';

describe('steadyBuild', () => {
  it('builds once while only the handlers are new closures', () => {
    const cache: SteadyCache<object> = {};
    let builds = 0;
    const build = () => { builds++; return {}; };
    const first = steadyBuild(cache, { label: 'Undo', onPress: () => 'a' }, build);
    const again = steadyBuild(cache, { label: 'Undo', onPress: () => 'b' }, build);
    expect(again).toBe(first);
    expect(builds).toBe(1);
  });

  it('builds again when something shown changes', () => {
    const cache: SteadyCache<{ flag: number }> = {};
    const a = steadyBuild(cache, { flag: 0 }, (p) => ({ flag: p.flag }));
    const b = steadyBuild(cache, { flag: 2 }, (p) => ({ flag: p.flag }));
    expect(b).not.toBe(a);
    expect(b.flag).toBe(2);
  });

  it("runs the latest render's handler from a value built earlier, nested ones too", () => {
    type P = { onPress: () => string; textSize: { onChange: (s: string) => string } };
    const cache: SteadyCache<P> = {};
    const built = steadyBuild<P, P>(cache, { onPress: () => 'first', textSize: { onChange: (s) => `first ${s}` } }, (p) => p);
    steadyBuild<P, P>(cache, { onPress: () => 'second', textSize: { onChange: (s) => `second ${s}` } }, (p) => p);
    expect(built.onPress()).toBe('second');
    expect(built.textSize.onChange('large')).toBe('second large');
  });

  it('builds again when a handler appears or goes, as a menu row does', () => {
    const cache: SteadyCache<object> = {};
    const a = steadyBuild(cache, { onReposition: () => undefined }, () => ({}));
    const b = steadyBuild(cache, {}, () => ({}));
    expect(b).not.toBe(a);
  });

  it('keeps a built value that is undefined', () => {
    const cache: SteadyCache<undefined> = {};
    let builds = 0;
    steadyBuild(cache, { on: false }, () => { builds++; return undefined; });
    steadyBuild(cache, { on: false }, () => { builds++; return undefined; });
    expect(builds).toBe(1);
  });
});

describe('steadyKey', () => {
  it('ignores which function a handler is, not whether it is there', () => {
    expect(steadyKey({ a: 1, f: () => 1 })).toBe(steadyKey({ a: 1, f: () => 2 }));
    expect(steadyKey({ a: 1, f: () => 1 })).not.toBe(steadyKey({ a: 1 }));
  });
});
