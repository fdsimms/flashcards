import { expect, test } from 'vitest';
import { Refusal } from '../../src/core/failure';
import { channelLinkOf, fetchChannel, listedNow, listedVideos, newestListed, newVideoIds, newVideosLabel, parseChannel, parseChannelPlaylists, parseFeed, resolveChannel, seenOf } from '../../src/reader/youtubeChannel';

const CHANNEL = 'UCbxb2fqe9oNgglAoYqsYOtQ';

// Trimmed from what YouTube's browse answered on 8 December 2026, keeping each piece's own path.
const badge = (text: string) => ({ thumbnailBadgeViewModel: { text, badgeStyle: 'THUMBNAIL_OVERLAY_BADGE_STYLE_DEFAULT' } });
const videoLockup = (id: string, title: string, length: string, ago: string) => ({
  richItemRenderer: { content: { lockupViewModel: {
    contentId: id,
    contentType: 'LOCKUP_CONTENT_TYPE_VIDEO',
    contentImage: { thumbnailViewModel: { image: { sources: [{ url: `https://i.ytimg.com/vi/${id}/hq720.jpg` }] }, overlays: [{ thumbnailBottomOverlayViewModel: { badges: [badge(length)] } }] } },
    metadata: { lockupMetadataViewModel: { title: { content: title }, metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: '65K views' } }, { text: { content: ago } }] }] } } } },
  } } },
});
const playlistLockup = (id: string, title: string, count: string) => ({
  lockupViewModel: {
    contentId: id,
    contentType: 'LOCKUP_CONTENT_TYPE_PLAYLIST',
    contentImage: { collectionThumbnailViewModel: { primaryThumbnail: { thumbnailViewModel: { image: { sources: [{ url: 'https://i.ytimg.com/vi/x/hqdefault.jpg' }] }, overlays: [{ thumbnailOverlayBadgeViewModel: { thumbnailBadges: [badge(count)] } }] } } } },
    metadata: { lockupMetadataViewModel: { title: { content: title } } },
  },
});
const channelPage = (items: unknown[]) => ({
  metadata: { channelMetadataRenderer: { title: 'Easy German', externalId: CHANNEL, avatar: { thumbnails: [{ url: 'https://yt3.googleusercontent.com/a=s900' }] } } },
  contents: { twoColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: { title: 'Videos', content: { richGridRenderer: { contents: items } } } }] } },
});

test('reads a channel from its links and handles, and nothing else', () => {
  expect(channelLinkOf(`https://www.youtube.com/channel/${CHANNEL}`)).toEqual({ id: CHANNEL });
  expect(channelLinkOf(`youtube.com/channel/${CHANNEL}/videos`)).toEqual({ id: CHANNEL });
  expect(channelLinkOf('https://www.youtube.com/@EasyGerman')).toEqual({ url: 'https://www.youtube.com/@EasyGerman' });
  expect(channelLinkOf('https://m.youtube.com/@EasyGerman/videos?si=x')).toEqual({ url: 'https://www.youtube.com/@EasyGerman' });
  expect(channelLinkOf('https://www.youtube.com/c/EasyGerman')).toEqual({ url: 'https://www.youtube.com/c/EasyGerman' });
  expect(channelLinkOf(' @EasyGerman ')).toEqual({ url: 'https://www.youtube.com/@EasyGerman' });
  expect(channelLinkOf('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
  expect(channelLinkOf('https://www.youtube.com/playlist?list=PLk1fjOl39-50kWobutO8NVFzbw9PHtbbg')).toBeNull();
  expect(channelLinkOf('https://youtu.be/dQw4w9WgXcQ')).toBeNull();
  expect(channelLinkOf('Easy German')).toBeNull();
});

test('a handle is looked up to its channel, and one YouTube can\'t find is refused', async () => {
  const asked: string[] = [];
  const found = async (url: string, init?: RequestInit) => {
    asked.push(`${url.split('?')[0]} ${JSON.parse(String(init?.body)).url}`);
    return new Response(JSON.stringify({ endpoint: { browseEndpoint: { browseId: CHANNEL, params: 'x' } } }));
  };
  expect(await resolveChannel(found, 'https://www.youtube.com/@EasyGerman')).toBe(CHANNEL);
  expect(asked).toEqual(['https://www.youtube.com/youtubei/v1/navigation/resolve_url https://www.youtube.com/@EasyGerman']);
  // A channel's own link needs no request.
  expect(await resolveChannel(async () => { throw new Error('asked'); }, `youtube.com/channel/${CHANNEL}`)).toBe(CHANNEL);
  const missing = async () => new Response(JSON.stringify({ error: { code: 404 } }), { status: 404 });
  await expect(resolveChannel(missing, 'https://www.youtube.com/@nobody')).rejects.toThrow("Couldn't find that channel on YouTube");
  await expect(resolveChannel(missing, 'https://www.youtube.com/@nobody')).rejects.toBeInstanceOf(Refusal);
});

test("a channel's page gives its name, picture and videos, leaving out what has no length", () => {
  const got = parseChannel(channelPage([
    videoLockup('9ckIoiTFgAY', 'Learn German with Me in the Austrian Alps', '14:32', '1 day ago'),
    videoLockup('0wMd6GlTlbE', 'Stuttgart in Slow German', '1:02:03', '5 days ago'),
    videoLockup('liveLiveLiv', 'Live now', 'LIVE', ''),
    { continuationItemRenderer: {} },
  ]));
  expect(got.title).toBe('Easy German');
  expect(got.thumbnail).toBe('https://yt3.googleusercontent.com/a=s900');
  expect(got.videos).toEqual([
    { id: '9ckIoiTFgAY', title: 'Learn German with Me in the Austrian Alps', channel: 'Easy German', seconds: 872, published: '1 day ago' },
    { id: '0wMd6GlTlbE', title: 'Stuttgart in Slow German', channel: 'Easy German', seconds: 3723, published: '5 days ago' },
  ]);
});

test("a channel's playlists, with YouTube's count of their videos", () => {
  expect(parseChannelPlaylists({ items: [playlistLockup('PLk1fjOl39-51j7LVOP09IDktNFItfC0FZ', 'Street Interviews', '670 videos'), playlistLockup('RDmix', 'Mix', '50 videos')] })).toEqual([
    { id: 'PLk1fjOl39-51j7LVOP09IDktNFItfC0FZ', title: 'Street Interviews', count: '670 videos', thumbnail: 'https://i.ytimg.com/vi/x/hqdefault.jpg' },
  ]);
});

test('a reply with no channel in it is refused, not shown as an empty channel', async () => {
  const empty = async () => new Response(JSON.stringify({ contents: {} }));
  await expect(fetchChannel(empty, CHANNEL)).rejects.toBeInstanceOf(Refusal);
  const refused = async () => new Response('', { status: 500 });
  await expect(fetchChannel(refused, CHANNEL)).rejects.toThrow("Couldn't read this channel from YouTube");
});

const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom">
 <title>Easy German</title>
 <entry>
  <id>yt:video:9ckIoiTFgAY</id>
  <yt:videoId>9ckIoiTFgAY</yt:videoId>
  <title>Fragen &amp; Antworten: &quot;Lieblingswort&quot;</title>
  <link rel="alternate" href="https://www.youtube.com/watch?v=9ckIoiTFgAY"/>
  <published>2026-12-07T17:00:35+00:00</published>
 </entry>
 <entry>
  <yt:videoId>shortShort1</yt:videoId>
  <title>A Short</title>
  <link rel="alternate" href="https://www.youtube.com/shorts/shortShort1"/>
  <published>2026-12-06T17:00:35+00:00</published>
 </entry>
 <entry>
  <yt:videoId>0wMd6GlTlbE</yt:videoId>
  <title>Stuttgart</title>
  <link rel="alternate" href="https://www.youtube.com/watch?v=0wMd6GlTlbE"/>
  <published>2026-12-03T17:00:35+00:00</published>
 </entry>
</feed>`;

test("a channel's feed lists its newest videos without Shorts, and new ones are those not seen", async () => {
  expect(parseFeed(FEED)).toEqual([
    { id: '9ckIoiTFgAY', title: 'Fragen & Antworten: "Lieblingswort"', published: '2026-12-07T17:00:35+00:00' },
    { id: '0wMd6GlTlbE', title: 'Stuttgart', published: '2026-12-03T17:00:35+00:00' },
  ]);
  const asked: string[] = [];
  const feed = async (url: string) => { asked.push(url); return new Response(FEED); };
  const listed = await listedNow(feed, 'channel', CHANNEL);
  expect(asked).toEqual([`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL}`]);
  expect(newVideoIds(listed, ['0wMd6GlTlbE', 'older000000'])).toEqual(['9ckIoiTFgAY']);
  expect(newVideosLabel(0)).toBeNull();
  expect(newVideosLabel(1)).toBe('1 new video');
  expect(newVideosLabel(3)).toBe('3 new videos');
  await expect(listedNow(async () => new Response('', { status: 404 }), 'channel', CHANNEL)).rejects.toBeInstanceOf(Refusal);
});

test("a follow's touch and hold lists its newest videos: the top of a channel's feed, the end of a playlist", async () => {
  const videos = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, title: id.toUpperCase() }));
  expect(newestListed('channel', videos).map((v) => v.id)).toEqual(['a', 'b', 'c', 'd']);
  expect(newestListed('playlist', videos).map((v) => v.id)).toEqual(['e', 'd', 'c', 'b']);
  expect(newestListed('playlist', videos.slice(0, 2)).map((v) => v.id)).toEqual(['b', 'a']);
  const feed = async () => new Response('<feed><entry><yt:videoId>9ckIoiTFgAY</yt:videoId><title>Fish &amp; chips</title></entry></feed>');
  expect(await listedVideos(feed, 'channel', CHANNEL)).toEqual([{ id: '9ckIoiTFgAY', title: 'Fish & chips' }]);
});

test('what is kept as seen has each video once and no more than the server keeps', () => {
  expect(seenOf(['a', 'b', 'a'])).toEqual(['a', 'b']);
  expect(seenOf(Array.from({ length: 600 }, (_, i) => String(i))).length).toBe(500);
});
