import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DeckRow } from '../../src/core/deckTree';
import { deckItems, followItems, grammarBookItems, listVideoItems, SCREENS, screenItems, settingItems, shelfTextItems } from '../../src/core/spotlightItems';
import type { PodcastFollow, ShelfText, VideoFollow } from '../../src/reader/api';

const APP = join(__dirname, '../../src/app');
const routes = readdirSync(APP, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));
/** The route file a path opens: a group's parenthesized name isn't part of the path. */
const routeFile = (path: string) => {
  const name = path === '/' ? 'index' : path.slice(1);
  return routes.find((f) => f.replace(/\([^)]*\)\//g, '').replace(/\.tsx$/, '') === name);
};

describe('screens the search can open', () => {
  it('each has a route', () => {
    for (const s of SCREENS) {
      const file = routeFile(s.path);
      expect(file, s.path).toBeDefined();
      expect(existsSync(join(APP, file!))).toBe(true);
      expect(readFileSync(join(APP, file!), 'utf8')).toContain('export default');
    }
  });

  it('are offered only with what they need', () => {
    const bare = screenItems({ reader: false, wanikani: false, sync: false }).map((i) => i.id);
    expect(bare).toContain('screen:/stats');
    expect(bare).not.toContain('screen:/read');
    expect(bare).not.toContain('screen:/wanikani');
  });
});

describe('deckItems', () => {
  const row = (deck: string, due: number, fresh: number) => ({ deck, due, fresh }) as DeckRow;

  it('offers Study only when something waits', () => {
    const [thai, sub] = deckItems([row('Thai', 3, 2), row('Thai::Food', 0, 0)]);
    expect(thai.detail).toBe('3 due, 2 new');
    expect(thai.quick?.go).toEqual({ type: 'push', path: '/review', params: { deck: 'Thai' } });
    expect(sub.title).toBe('Food');
    expect(sub.detail).toBe('Nothing due');
    expect(sub.quick).toBeUndefined();
  });
});

describe('followItems', () => {
  it('plays a show’s latest and opens a playlist', () => {
    const show = { feed: 'https://x/feed', title: 'Inner French', author: '', artwork: '', language: 'fr' } as PodcastFollow;
    const list = { kind: 'playlist', source: 'PL1', title: 'Easy Thai', author: '', thumbnail: '', language: 'th' } as VideoFollow;
    const [s, v] = followItems([show], [list]);
    expect(s.quick?.go).toMatchObject({ type: 'latest', later: false });
    expect(v.go).toEqual({ type: 'push', path: '/playlist', params: { id: 'PL1', language: 'th' } });
  });
});

describe('shelfTextItems', () => {
  it('opens an added video on Watch and a text in the reader', () => {
    const base = { id: 1, title: 'A', title_english: '', topic: '', form: 'dialogue' };
    const [video, text] = shelfTextItems([{ ...base, video: { channel: 'C' } } as ShelfText, { ...base, id: 2 } as ShelfText], 'th');
    expect(video).toMatchObject({ group: 'listen', go: { path: '/watch', params: { text: '1' } } });
    expect(text).toMatchObject({ group: 'read', go: { path: '/reader' } });
  });
});

describe('listVideoItems', () => {
  it('opens a video with its text when it has one, and shares that row’s id', () => {
    const follow = { kind: 'playlist', source: 'PL1', title: 'Easy Thai', language: 'th' } as VideoFollow;
    const videos = [{ id: 'aaaaaaaaaaa', title: 'One', channel: '', seconds: 1 }, { id: 'bbbbbbbbbbb', title: 'Two', channel: '', seconds: 1 }];
    const [bare, added] = listVideoItems(follow, videos, new Map([['bbbbbbbbbbb', { textId: 7, preparing: false }]]));
    expect(bare).toMatchObject({ id: 'video:aaaaaaaaaaa', detail: 'Easy Thai', go: { path: '/watch', params: { video: 'aaaaaaaaaaa', language: 'th' } } });
    expect(added).toMatchObject({ id: 'text:7', go: { params: { text: '7' } } });
  });
});

describe('settingItems', () => {
  it('finds settings as Settings’ search does', () => {
    const found = settingItems('silent');
    expect(found.length).toBeGreaterThan(0);
    expect(found[0].go).toMatchObject({ type: 'push' });
    expect(settingItems('')).toEqual([]);
  });
});

describe('grammarBookItems', () => {
  it('names the look up as each language needs it', () => {
    expect((['pl', 'th'] as const).map((l) => grammarBookItems(l).find((i) => i.id === `grammar-look-up:${l}`)?.title)).toEqual(['Look up a Polish form or ending', 'Look up what a Thai word does']);
    for (const i of grammarBookItems('th')) expect(routeFile((i.go as { path: string }).path), i.id).toBeDefined();
  });

  const found = grammarBookItems('pl');
  const by = (id: string) => found.find((i) => i.id === id);

  it('opens the contents, the look up and each page where it is', () => {
    expect(by('grammar-book:pl')).toMatchObject({ title: 'Polish grammar', go: { path: '/tool', params: { id: 'grammar', language: 'pl' } } });
    expect(by('grammar-look-up:pl')?.go).toEqual({ type: 'push', path: '/grammar-look-up', params: { language: 'pl' } });
    expect(by('grammar:pl.genitive')?.go).toEqual({ type: 'push', path: '/read-grammar-point', params: { id: 'pl.genitive' } });
    expect(by('grammar:pl.book.gender')?.go).toEqual({ type: 'push', path: '/grammar-page', params: { id: 'pl.book.gender' } });
    expect(by('grammar:pl.book.sounds')?.go).toEqual({ type: 'push', path: '/sounds', params: { language: 'pl' } });
    for (const i of found) expect(routeFile((i.go as { path: string }).path), i.id).toBeDefined();
  });

  it('has each row once, and nothing for a language with no book', () => {
    expect(new Set(found.map((i) => i.id)).size).toBe(found.length);
    expect(found.length).toBeGreaterThan(50);
    expect(grammarBookItems('ru')).toEqual([]);
  });
});
