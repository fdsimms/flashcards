import { expect, test } from 'vitest';
import { followKey, followKindLabel, parseFollowKey, parseVideoFollows, videoFollowsIn } from '../../src/reader/videoFollows';

const CHANNEL = 'UCbxb2fqe9oNgglAoYqsYOtQ';

test('a follow key names its channel or playlist and reads back', () => {
  expect(followKey('channel', CHANNEL)).toBe(`channel:${CHANNEL}`);
  expect(parseFollowKey(`channel:${CHANNEL}`)).toEqual({ kind: 'channel', source: CHANNEL });
  expect(parseFollowKey('playlist:PLk1fjOl39-50kWobutO8NVFzbw9PHtbbg')).toEqual({ kind: 'playlist', source: 'PLk1fjOl39-50kWobutO8NVFzbw9PHtbbg' });
  expect(parseFollowKey('show:abc')).toBeNull();
  expect(parseFollowKey('channel:../../x')).toBeNull();
  expect(followKindLabel('channel')).toBe('Channel');
  expect(followKindLabel('playlist')).toBe('Playlist');
});

test("the phone's copy keeps well-formed follows and leaves out the rest", () => {
  const good = { kind: 'channel', source: CHANNEL, language: 'de', title: 'Easy German', author: '', thumbnail: 'https://x/a.jpg', seen: ['9ckIoiTFgAY', 3] };
  expect(parseVideoFollows([good, { ...good, kind: 'show' }, { ...good, language: 'xx' }, { ...good, source: '' }, null, 'x'])).toEqual([
    { ...good, seen: ['9ckIoiTFgAY'] },
  ]);
  expect(parseVideoFollows([{ kind: 'playlist', source: 'PL123456789012', language: 'th', title: 'Kru Wee' }])).toEqual([
    { kind: 'playlist', source: 'PL123456789012', language: 'th', title: 'Kru Wee', author: '', thumbnail: '', seen: [] },
  ]);
  expect(parseVideoFollows({})).toEqual([]);
});

test('lists a language only the channels and playlists followed in it', () => {
  const f = (source: string, language: 'th' | 'de') => ({ kind: 'channel' as const, source, language, title: source, author: '', thumbnail: '', seen: [] });
  expect(videoFollowsIn([f('a', 'th'), f('b', 'de')], 'de').map((x) => x.source)).toEqual(['b']);
});
