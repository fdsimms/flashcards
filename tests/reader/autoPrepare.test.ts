import { expect, test } from 'vitest';
import { Refusal } from '../../src/core/failure';
import type { AutoPrepare } from '../../src/reader/api';
import { autoVideoPass, isAutoPrepared, limitLabel, spentLabel, VIDEOS_PER_PASS } from '../../src/reader/autoPrepare';
import { VideoHasNoCaptions, type VideoCaptions } from '../../src/reader/youtubeCaptions';

const CHANNEL = 'UCbxb2fqe9oNgglAoYqsYOtQ';
const PLAYLIST = 'PLk1fjOl39-50kWobutO8NVFzbw9PHtbbg';
const read = (id: string): VideoCaptions => ({ title: id, channel: 'Easy German', generated: false, cues: [{ start: 0, duration: 1, text: 'Hallo' }], description: '', published: '' });

/** A server that prepares whatever it's sent until `limitAfter` are prepared, recording what it's asked. */
function server(state: AutoPrepare, opts: { fresh?: Record<string, string[]>; room?: boolean; limitAfter?: number } = {}) {
  const sent: { source: string; link: string; refused?: string | null; captions?: unknown }[] = [];
  let made = 0;
  const api = {
    autoPrepare: async () => state,
    autoNewVideos: async (_kind: string, source: string, ids: string[]) => ({ ids: (opts.fresh?.[source] ?? ids), room: opts.room ?? true }),
    autoPrepareVideo: async (body: { source: string; link: string; refused?: string | null; captions?: unknown }) => {
      sent.push(body);
      if (body.refused) return { outcome: body.refused, id: null };
      if (opts.limitAfter !== undefined && made >= opts.limitAfter) return { outcome: 'limit', id: null };
      made++;
      return { outcome: 'prepared', id: made };
    },
  };
  return { api, sent };
}

const state: AutoPrepare = {
  limit_usd: 10,
  spent_usd: 0,
  sources: [
    { kind: 'podcast', source: 'https://feeds.example.com/a.xml', language: 'pl' },
    { kind: 'channel', source: CHANNEL, language: 'de' },
    { kind: 'playlist', source: PLAYLIST, language: 'th' },
  ],
};

test("each channel's and playlist's new videos are read in its language and sent, a few a pass", async () => {
  const { api, sent } = server(state, { fresh: { [CHANNEL]: ['a1', 'a2', 'a3', 'a4'], [PLAYLIST]: ['b1'] } });
  const asked: string[] = [];
  const prepared = await autoVideoPass({
    api: api as never,
    listed: async (kind, source) => { asked.push(`${kind} ${source}`); return ['x']; },
    captions: async (id, language, name) => { asked.push(`${id} ${language} ${name}`); return read(id); },
  });
  expect(prepared).toBe(VIDEOS_PER_PASS + 1);
  expect(asked).toEqual([`channel ${CHANNEL}`, 'a1 de German', 'a2 de German', 'a3 de German', `playlist ${PLAYLIST}`, 'b1 th Thai']);
  expect(sent.map((s) => s.link)).toEqual(['https://youtu.be/a1', 'https://youtu.be/a2', 'https://youtu.be/a3', 'https://youtu.be/b1']);
});

test('a video with no subtitles is sent with why, and one YouTube failed on is left for next time', async () => {
  const { api, sent } = server(state, { fresh: { [CHANNEL]: ['none', 'flaky', 'ok'], [PLAYLIST]: [] } });
  const prepared = await autoVideoPass({
    api: api as never,
    listed: async () => [],
    captions: async (id) => {
      if (id === 'none') throw new VideoHasNoCaptions('This video has no German subtitles.');
      if (id === 'flaky') throw new Refusal("Couldn't reach YouTube.");
      return read(id);
    },
  });
  expect(prepared).toBe(1);
  expect(sent.map((s) => [s.link, s.refused ?? null])).toEqual([
    ['https://youtu.be/none', 'This video has no German subtitles.'],
    ['https://youtu.be/ok', null],
  ]);
});

test('it stops once the limit is reached, and reads nothing with no room left', async () => {
  const limited = server(state, { fresh: { [CHANNEL]: ['a1', 'a2'], [PLAYLIST]: ['b1'] }, limitAfter: 1 });
  expect(await autoVideoPass({ api: limited.api as never, listed: async () => [], captions: async (id) => read(id) })).toBe(1);
  expect(limited.sent.map((s) => s.link)).toEqual(['https://youtu.be/a1', 'https://youtu.be/a2']);

  const full = server(state, { room: false });
  let readAny = false;
  await autoVideoPass({ api: full.api as never, listed: async () => ['a'], captions: async (id) => { readAny = true; return read(id); } });
  expect(readAny).toBe(false);
});

test('a channel YouTube would not list is skipped and the rest go on', async () => {
  const { api, sent } = server(state, { fresh: { [PLAYLIST]: ['b1'] } });
  await autoVideoPass({
    api: api as never,
    listed: async (kind) => { if (kind === 'channel') throw new Refusal('no'); return ['b1']; },
    captions: async (id) => read(id),
  });
  expect(sent.map((s) => s.source)).toEqual([PLAYLIST]);
});

test('labels for the limit and what is spent', () => {
  expect(spentLabel(3.2, new Date(2026, 11, 8, 12))).toBe('$3.20 spent in December');
  expect(limitLabel(10)).toBe('$10');
  expect(limitLabel(7.5)).toBe('$7.50');
  expect(isAutoPrepared(state, 'channel', CHANNEL)).toBe(true);
  expect(isAutoPrepared(state, 'playlist', CHANNEL)).toBe(false);
  expect(isAutoPrepared(null, 'channel', CHANNEL)).toBe(false);
});
