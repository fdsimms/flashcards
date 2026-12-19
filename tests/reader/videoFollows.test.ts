import { expect, test } from 'vitest';
import { followKey, followKindLabel, parseVideoFollows } from '../../src/reader/videoFollows';

const CHANNEL = 'UCbxb2fqe9oNgglAoYqsYOtQ';

test('a follow key names its channel or playlist', () => {
  expect(followKey('channel', CHANNEL)).toBe(`channel:${CHANNEL}`);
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
